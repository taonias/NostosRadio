using Nostos.Api.Background;
using Nostos.Api.Common;
using Nostos.Api.Services;

namespace Nostos.Api.Tests;

public sealed class SearchTextTests
{
    [Theory]
    [InlineData("Νόστος", "νοστοσ nostos")]
    [InlineData("Φωτεινή Γαλάνη", "φωτεινη γαλανη foteini galani")]
    [InlineData("Στεργιοπούλου", "στεργιοπουλου stergiopoulou")]
    [InlineData("Kaho Ito", "kaho ito")]
    public void Build_indexes_greek_and_latin_without_accents(string input, string expected) =>
        Assert.Equal(expected, SearchText.Build(input));

    [Fact]
    public void Terms_escape_like_wildcards() =>
        Assert.Equal(["100\\%", "a\\_b"], SearchText.Terms("100% a_b"));

    [Theory]
    [InlineData("φωτεινή-γαλάνη", "foteini-galani")]
    [InlineData("dj-snatch-%cf%83%cf%84%ce%ad%ce%bb%ce%b9%ce%bf%cf%82", "dj-snatch-stelios")]
    [InlineData("100.6 TakeOver – Άννα", "100-6-takeover-anna")]
    public void Slug_transliterates_and_decodes(string input, string expected) =>
        Assert.Equal(expected, Slug.From(input));
}

public sealed class ScheduleResolutionTests
{
    private static readonly DateTimeOffset Day = new(2026, 12, 4, 0, 0, 0, TimeSpan.Zero);

    private static ScheduleOccurrence Occ(string title, int startHour, int endHour) =>
        new(Guid.NewGuid(), title.ToLowerInvariant(), title, null, [], [], Day.AddHours(startHour), Day.AddHours(endHour), false, false, false);

    [Fact]
    public void Later_slot_takes_over_from_earlier_overlapping_slot()
    {
        var result = ScheduleService.ResolveOverlaps([Occ("Morning", 7, 10), Occ("EarlyBird", 8, 10)]);

        Assert.Collection(result,
            r => { Assert.Equal("Morning", r.Title); Assert.Equal(Day.AddHours(8), r.EndsAt); },
            r => Assert.Equal("EarlyBird", r.Title));
    }

    [Fact]
    public void Shorter_slot_wins_when_both_start_together()
    {
        var result = ScheduleService.ResolveOverlaps([Occ("Mix", 13, 17), Occ("Takeover", 13, 14)]);

        Assert.Collection(result,
            r => Assert.Equal("Takeover", r.Title),
            r => { Assert.Equal("Mix", r.Title); Assert.Equal(Day.AddHours(14), r.StartsAt); });
    }

    [Fact]
    public void Subtract_splits_an_occurrence_around_a_special()
    {
        var pieces = ScheduleService.Subtract(Occ("Mix", 13, 17), (Day.AddHours(14), Day.AddHours(15))).ToList();

        Assert.Equal(2, pieces.Count);
        Assert.Equal(Day.AddHours(14), pieces[0].EndsAt);
        Assert.Equal(Day.AddHours(15), pieces[1].StartsAt);
    }
}

public sealed class StreamMetadataTests
{
    [Theory]
    [InlineData("Arab Strap - The Turning of Our Bones", "Arab Strap", "The Turning of Our Bones")]
    [InlineData("Station ID", null, "Station ID")]
    public void Split_separates_artist_and_title(string raw, string? artist, string title)
    {
        var (a, t) = StreamMetadataWorker.Split(raw, " - ");
        Assert.Equal(artist, a);
        Assert.Equal(title, t);
    }
}
