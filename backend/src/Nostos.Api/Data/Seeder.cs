using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Nostos.Api.Common;
using Nostos.Api.Domain;
using Nostos.Api.Options;

namespace Nostos.Api.Data;

/// <summary>
/// Seeds the taxonomy and the station's weekly line-up (snapshot of nostosradio.gr/live, December 2026),
/// plus optional demo episodes. Runs only on an empty database.
/// </summary>
public sealed class Seeder(NostosDbContext db, IOptions<SeedOptions> options, ILogger<Seeder> logger)
{
    private const string Uploads = "https://nostosradio.gr/wp-content/uploads";
    private const string DemoAudio = "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-{0}.mp3";

    private static readonly DayOfWeek[] Weekdays = [DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday, DayOfWeek.Friday];

    private sealed record ShowSeed(string WpSlug, string Title, string Image, string[] Hosts, string[] Tags, (DayOfWeek[] Days, int Hour, int Minutes)[] Slots);

    private static readonly ShowSeed[] Shows =
    [
        new("spyros-hountas-hrysa-oikonomopoulou", "Σπύρος Χούντας", $"{Uploads}/2023/01/Adobe-Express-Photo-project-02-October-2026-at-11.40.17.png",
            ["Σπύρος Χούντας", "Χρύσα Οικονομοπούλου"], ["morning", "greek"], [(Weekdays, 7, 180)]),
        new("nikos-nivo-vourliotis", "Early Bird Feat. Νίκος NiVo Βουρλιώτης", $"{Uploads}/2023/01/Adobe-Express-Photo-project-02-October-2026-at-11.51.02.png",
            ["Νίκος NiVo Βουρλιώτης"], ["morning", "hip-hop"], [([DayOfWeek.Friday], 8, 120)]),
        new("kafka-katerina-kafentzi", "Kafka (Κατερίνα Καφεντζή)", $"{Uploads}/2023/01/Adobe-Express-Photo-project-02-October-2026-at-12.05.19-1024x768.png",
            ["Κατερίνα Καφεντζή"], ["spoken-word", "indie"], [(Weekdays, 10, 60)]),
        new("φωτεινή-γαλάνη", "Φωτεινή Γαλάνη", $"{Uploads}/2023/01/Adobe-Express-Photo-project-04-October-2026-at-09.50.10.png",
            ["Φωτεινή Γαλάνη"], ["indie", "focus"], [(Weekdays, 11, 120)]),
        new("nostos-100-6-takeover", "Nostos 100.6 Takeover", $"{Uploads}/2025/12/Untitled-2-1.png",
            [], ["electronic", "dancefloor"], [([DayOfWeek.Friday], 13, 60)]),
        new("nostos-mix", "Nostos Mix", $"{Uploads}/2023/11/smoke-2-768x1024.jpg",
            [], ["on-the-road", "focus"], [(Weekdays, 13, 240), ([DayOfWeek.Saturday], 6, 840), ([DayOfWeek.Sunday], 6, 960)]),
        new("ηλιάνα-στεργιοπούλου", "Ηλιάνα Στεργιοπούλου", $"{Uploads}/2023/01/Adobe-Express-Photo-project-02-October-2026-at-12.30.26-1024x768.png",
            ["Ηλιάνα Στεργιοπούλου"], ["soul", "on-the-road"], [(Weekdays, 17, 120)]),
        new("dj-snatch-στέλιος-καραβίτης", "DJ Snatch (Στέλιος Καραβίτης)", $"{Uploads}/2023/01/Adobe-Express-Photo-project-04-October-2026-at-10.06.21-1024x769.png",
            ["DJ Snatch"], ["disco", "dancefloor"], [([DayOfWeek.Saturday], 20, 120)]),
        new("washed-out", "Washed Out", $"{Uploads}/2023/11/smoke-1-1024x683.jpg",
            [], ["ambient", "late-night"],
            [([DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday, DayOfWeek.Friday], 23, 420),
             ([DayOfWeek.Sunday], 0, 360), ([DayOfWeek.Sunday], 22, 480)]),
    ];

    private static readonly (string Slug, string En, string El, TagKind Kind)[] Taxonomy =
    [
        ("ambient", "Ambient", "Ambient", TagKind.Genre), ("jazz", "Jazz", "Τζαζ", TagKind.Genre), ("house", "House", "House", TagKind.Genre),
        ("techno", "Techno", "Techno", TagKind.Genre), ("folk", "Folk", "Φολκ", TagKind.Genre), ("hip-hop", "Hip-hop", "Hip-hop", TagKind.Genre),
        ("experimental", "Experimental", "Πειραματική", TagKind.Genre), ("soul", "Soul", "Soul", TagKind.Genre),
        ("electronic", "Electronic", "Ηλεκτρονική", TagKind.Genre), ("spoken-word", "Spoken word", "Λόγος", TagKind.Genre),
        ("world", "World", "World", TagKind.Genre), ("indie", "Indie", "Indie", TagKind.Genre), ("disco", "Disco", "Disco", TagKind.Genre),
        ("dub", "Dub", "Dub", TagKind.Genre), ("greek", "Greek", "Ελληνική", TagKind.Genre), ("rock", "Rock", "Ροκ", TagKind.Genre),
        ("focus", "Focus", "Συγκέντρωση", TagKind.Mood), ("late-night", "Late night", "Αργά τη νύχτα", TagKind.Mood),
        ("morning", "Morning", "Πρωινό", TagKind.Mood), ("sunday-slow", "Sunday slow", "Κυριακάτικο", TagKind.Mood),
        ("dancefloor", "Dancefloor", "Πίστα", TagKind.Mood), ("study", "Study", "Διάβασμα", TagKind.Mood),
        ("on-the-road", "On the road", "Στο δρόμο", TagKind.Mood),
    ];

    private static readonly (string Artist, string Title)[] DemoTracks =
    [
        ("Kaho Ito", "Blue Hour Drift"), ("Osei & Lin", "Velvet Static"), ("Mira Osei", "Harbour Lights"),
        ("Northbound", "Slow Tide"), ("Hana Sato", "Paper Moon (Dub)"), ("Ren Akira", "Glass Corridor"),
    ];

    public async Task SeedAsync(CancellationToken ct)
    {
        if (!options.Value.Enabled || await db.Shows.AnyAsync(ct)) return;

        var tags = Taxonomy.Select((t, i) => new Tag { Slug = t.Slug, NameEn = t.En, NameEl = t.El, Kind = t.Kind, SortOrder = i }).ToList();
        db.Tags.AddRange(tags);

        var presenters = new Dictionary<string, Presenter>();
        var shows = new List<Show>();
        foreach (var seed in Shows)
        {
            var show = new Show
            {
                Slug = Slug.From(seed.WpSlug),
                Title = seed.Title,
                ImageUrl = seed.Image,
                WebsiteUrl = $"https://nostosradio.gr/producers/{Uri.EscapeDataString(seed.WpSlug)}/",
                Source = ContentSource.WordPress,
                Tags = tags.Where(t => seed.Tags.Contains(t.Slug)).ToList(),
            };
            foreach (var name in seed.Hosts)
            {
                if (!presenters.TryGetValue(name, out var presenter))
                {
                    presenter = new Presenter { Slug = Slug.From(name), Name = name, City = "Athens", SearchText = SearchText.Build(name) };
                    if (seed.Hosts.Length == 1) presenter.ImageUrl = seed.Image;
                    presenters[name] = presenter;
                }
                show.Presenters.Add(presenter);
            }
            foreach (var (days, hour, minutes) in seed.Slots)
                foreach (var day in days)
                    show.Slots.Add(new ScheduleSlot { Day = day, Start = new TimeOnly(hour, 0), DurationMinutes = minutes });

            show.SearchText = SearchText.Build([show.Title, .. seed.Hosts]);
            shows.Add(show);
        }
        db.Shows.AddRange(shows);

        db.Picks.AddRange(
            new EditorialPick
            {
                Title = "Nostos 100.6 Takeover", Subtitle = "Guest DJs take over the frequency every Friday · Κάθε Παρασκευή",
                ImageUrl = $"{Uploads}/2025/12/Untitled-2-1.png", TargetType = PickTarget.Show, Target = "nostos-100-6-takeover", IsHero = true,
            },
            new EditorialPick
            {
                Title = "Washed Out", Subtitle = "Late-night drift, every night from 23:00",
                ImageUrl = $"{Uploads}/2023/11/smoke-1-1024x683.jpg", TargetType = PickTarget.Show, Target = "washed-out", SortOrder = 1,
            },
            new EditorialPick
            {
                Title = "nostosradio.gr", Subtitle = "Interviews, mixtapes and events",
                TargetType = PickTarget.Url, Target = "https://nostosradio.gr", SortOrder = 2,
            });

        await db.SaveChangesAsync(ct);

        if (options.Value.DemoContent) await SeedDemoAsync(shows, tags, ct);
        logger.LogInformation("Seeded {Shows} shows and {Tags} tags", shows.Count, tags.Count);
    }

    private async Task SeedDemoAsync(List<Show> shows, List<Tag> tags, CancellationToken ct)
    {
        var now = DateTimeOffset.UtcNow;
        var episodes = new List<Episode>();
        var n = 0;
        foreach (var show in shows)
        {
            for (var i = 0; i < 2; i++)
            {
                n++;
                var title = $"{show.Title} · {now.AddDays(-7 * (i + 1)):dd.MM.yyyy}";
                var episode = new Episode
                {
                    ShowId = show.Id,
                    Slug = Slug.From($"{show.Slug}-demo-{i + 1}"),
                    Title = title,
                    Description = "Demo episode with sample audio (SoundHelix). Disable Seed:DemoContent in production.",
                    PublishedAt = now.AddDays(-7 * (i + 1)).AddHours(-n),
                    DurationSeconds = 360,
                    AudioUrl = string.Format(DemoAudio, n % 16 + 1),
                    Kind = EpisodeKind.Episode,
                    Tags = show.Tags.ToList(),
                    SearchText = SearchText.Build(title, show.Title),
                };
                episode.Tracks = DemoTracks.Select((t, index) => new TrackEntry
                {
                    EpisodeId = episode.Id, Position = index + 1, OffsetSeconds = index * 60, Artist = t.Artist, Title = t.Title,
                    SearchText = SearchText.Build(t.Artist, t.Title),
                }).ToList();
                episodes.Add(episode);
            }
        }
        db.Episodes.AddRange(episodes);

        db.Collections.Add(new Collection
        {
            Slug = "summer-of-dub", Title = "Summer of Dub", Subtitle = "Editor's pick", ImageUrl = $"{Uploads}/2023/11/smoke-2-768x1024.jpg",
            Items = episodes.Take(6).Select((e, i) => new CollectionItem { EpisodeId = e.Id, Position = i }).ToList(),
        });

        db.Competitions.Add(new Competition
        {
            Slug = "demo-double-pass", Title = "Win a double pass · Κέρδισε διπλή πρόσκληση", Description = "Demo competition.",
            Question = "Which frequency is Nostos on?", EndsAt = now.AddDays(10), IsActive = true,
        });
        db.Events.Add(new StationEvent
        {
            Slug = "demo-nostos-night", Title = "Nostos Night", Venue = "Six d.o.g.s", City = "Athens", StartsAt = now.AddDays(12),
            Url = "https://nostosradio.gr/events/",
        });

        await db.SaveChangesAsync(ct);
    }
}
