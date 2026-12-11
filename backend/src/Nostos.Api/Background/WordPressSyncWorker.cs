using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Nostos.Api.Common;
using Nostos.Api.Data;
using Nostos.Api.Domain;
using Nostos.Api.Integrations;
using Nostos.Api.Options;
using Nostos.Api.Services;

namespace Nostos.Api.Background;

/// <summary>Imports shows, episodes (with their SoundCloud audio), events and competitions from nostosradio.gr.</summary>
public sealed class WordPressSyncWorker(
    IServiceScopeFactory scopes,
    IOptionsMonitor<WordPressOptions> options,
    ILogger<WordPressSyncWorker> logger) : PeriodicWorker(scopes, logger)
{
    protected override TimeSpan InitialDelay => TimeSpan.FromSeconds(10);
    protected override string SignalName => SyncSignal.WordPress;
    protected override bool IsEnabled => options.CurrentValue.Enabled && !string.IsNullOrWhiteSpace(options.CurrentValue.BaseUrl);
    protected override TimeSpan Interval => TimeSpan.FromMinutes(Math.Max(5, options.CurrentValue.SyncIntervalMinutes));

    protected override Task RunOnceAsync(IServiceProvider services, CancellationToken ct) =>
        services.GetRequiredService<WordPressImporter>().RunAsync(ct);
}

public sealed class WordPressImporter(
    NostosDbContext db,
    WordPressClient wp,
    PushNotificationService push,
    IOptionsMonitor<WordPressOptions> options,
    TimeProvider clock,
    ILogger<WordPressImporter> logger)
{
    public async Task RunAsync(CancellationToken ct)
    {
        var o = options.CurrentValue;
        if (o.ShowsPostType is { Length: > 0 } showsType) await ImportShowsAsync(showsType, ct);
        foreach (var source in o.EpisodeSources) await ImportEpisodesAsync(source, ct);
        if (o.EventsPostType is { Length: > 0 } eventsType) await ImportEventsAsync(eventsType, ct);
        if (o.CompetitionsPostType is { Length: > 0 } competitionsType) await ImportCompetitionsAsync(competitionsType, ct);
    }

    private async IAsyncEnumerable<WpPost> PostsAsync(string postType, [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken ct)
    {
        var o = options.CurrentValue;
        for (var page = 1; page <= Math.Max(1, o.MaxPages); page++)
        {
            var posts = await wp.GetPostsAsync(postType, page, Math.Clamp(o.PageSize, 1, 100), ct);
            foreach (var post in posts) yield return post;
            if (posts.Count < o.PageSize) yield break;
        }
    }

    private async Task ImportShowsAsync(string postType, CancellationToken ct)
    {
        var created = 0;
        await foreach (var post in PostsAsync(postType, ct))
        {
            var externalId = $"{postType}:{post.Id}";
            var slug = Slug.From(post.Slug);
            var show = await db.Shows.FirstOrDefaultAsync(s => s.Source == ContentSource.WordPress && s.ExternalId == externalId, ct)
                       ?? await db.Shows.FirstOrDefaultAsync(s => s.Slug == slug, ct);
            if (show is null)
            {
                show = new Show { Slug = slug, Title = post.Title };
                db.Shows.Add(show);
                created++;
            }
            show.Source = ContentSource.WordPress;
            show.ExternalId = externalId;
            show.ImageUrl = post.ImageUrl ?? show.ImageUrl;
            show.WebsiteUrl = post.Link;
            show.Description ??= Html.ToPlainText(post.ExcerptHtml);
            show.SearchText = SearchText.Build(show.Title, show.Description);
        }
        await db.SaveChangesAsync(ct);
        logger.LogInformation("WordPress shows synced ({Created} new)", created);
    }

    private async Task ImportEpisodesAsync(WordPressEpisodeSource source, CancellationToken ct)
    {
        var o = options.CurrentValue;
        var kind = Enum.TryParse<EpisodeKind>(source.Kind, true, out var k) ? k : EpisodeKind.Episode;
        var notifyAfter = clock.GetUtcNow().AddHours(-o.NotifyNewEpisodesWithinHours);
        var fresh = new List<Episode>();

        await foreach (var post in PostsAsync(source.PostType, ct))
        {
            var externalId = $"{source.PostType}:{post.Id}";
            var episode = await db.Episodes.FirstOrDefaultAsync(e => e.Source == ContentSource.WordPress && e.ExternalId == externalId, ct);
            var isNew = episode is null;
            if (episode is null)
            {
                var show = await ResolveShowAsync(source, post, ct);
                episode = new Episode
                {
                    ShowId = show.Id,
                    Slug = await UniqueEpisodeSlugAsync(Slug.From(post.Slug), ct),
                    Source = ContentSource.WordPress,
                    ExternalId = externalId,
                    Kind = kind,
                };
                db.Episodes.Add(episode);
            }

            episode.Title = post.Title;
            episode.PublishedAt = post.PublishedAt;
            episode.ImageUrl = post.ImageUrl ?? episode.ImageUrl;
            episode.ExternalUrl = post.Link;
            episode.Description ??= Html.ToPlainText(post.ExcerptHtml);

            if (o.ExtractAudioFromPage && episode.SoundCloudTrackId is null && episode.AudioUrl is null && post.Link.Length > 0)
            {
                try
                {
                    var audio = await wp.ExtractAudioAsync(post.Link, ct);
                    episode.SoundCloudTrackId = audio?.SoundCloudTrackId;
                    episode.SoundCloudSecretToken = audio?.SoundCloudSecretToken;
                    episode.AudioUrl = audio?.AudioUrl;
                }
                catch (HttpRequestException ex)
                {
                    logger.LogWarning("Could not read audio from {Url}: {Message}", post.Link, ex.Message);
                }
            }

            episode.IsPublished = episode.SoundCloudTrackId is not null || episode.AudioUrl is not null;
            var showTitle = await db.Shows.Where(s => s.Id == episode.ShowId).Select(s => s.Title).FirstOrDefaultAsync(ct);
            episode.SearchText = SearchText.Build(episode.Title, showTitle, episode.Description);
            await db.SaveChangesAsync(ct);

            if (isNew && episode.IsPublished && episode.PublishedAt > notifyAfter) fresh.Add(episode);
        }

        logger.LogInformation("WordPress {PostType} synced ({New} recent new episodes)", source.PostType, fresh.Count);
        foreach (var group in fresh.GroupBy(e => e.ShowId))
        {
            var show = await db.Shows.AsNoTracking().FirstAsync(s => s.Id == group.Key, ct);
            var followers = await db.Follows.Where(f => f.ShowId == group.Key).Select(f => f.UserId).ToListAsync(ct);
            var latest = group.OrderByDescending(e => e.PublishedAt).First();
            await push.NotifyUsersAsync(followers, NotificationCategory.NewEpisode, show.Title, latest.Title, $"nostos://episode/{latest.Id}", ct);
        }
    }

    private async Task<Show> ResolveShowAsync(WordPressEpisodeSource source, WpPost post, CancellationToken ct)
    {
        var map = options.CurrentValue.ShowSlugMap;
        var term = source.ShowTaxonomy is null ? null : post.Terms.FirstOrDefault(t => t.Taxonomy == source.ShowTaxonomy);

        string slug;
        string title;
        if (term is not null)
        {
            slug = map.TryGetValue(term.Slug, out var mapped) ? mapped : Slug.From(term.Slug);
            title = term.Name;
        }
        else
        {
            slug = source.DefaultShowSlug;
            title = source.DefaultShowTitle ?? source.DefaultShowSlug;
        }

        var show = await db.Shows.FirstOrDefaultAsync(s => s.Slug == slug, ct);
        if (show is not null) return show;

        show = new Show { Slug = slug, Title = title, Source = ContentSource.WordPress, SearchText = SearchText.Build(title) };
        db.Shows.Add(show);
        await db.SaveChangesAsync(ct);
        return show;
    }

    private async Task<string> UniqueEpisodeSlugAsync(string baseSlug, CancellationToken ct)
    {
        var slug = baseSlug;
        for (var i = 2; await db.Episodes.AnyAsync(e => e.Slug == slug, ct); i++) slug = $"{baseSlug}-{i}";
        return slug;
    }

    private async Task ImportEventsAsync(string postType, CancellationToken ct)
    {
        await foreach (var post in PostsAsync(postType, ct))
        {
            var externalId = $"{postType}:{post.Id}";
            var ev = await db.Events.FirstOrDefaultAsync(e => e.Source == ContentSource.WordPress && e.ExternalId == externalId, ct);
            if (ev is null)
            {
                var slug = Slug.From(post.Slug);
                if (await db.Events.AnyAsync(e => e.Slug == slug, ct)) slug = $"{slug}-{post.Id}";
                ev = new StationEvent { Slug = slug, Source = ContentSource.WordPress, ExternalId = externalId };
                db.Events.Add(ev);
            }
            ev.Title = post.Title;
            ev.ImageUrl = post.ImageUrl ?? ev.ImageUrl;
            ev.Url = post.Link;
            ev.PublishedAt = post.PublishedAt;
            ev.Description ??= Html.ToPlainText(post.ExcerptHtml);
        }
        await db.SaveChangesAsync(ct);
    }

    private async Task ImportCompetitionsAsync(string postType, CancellationToken ct)
    {
        var activeSlug = options.CurrentValue.CompetitionsActiveCategorySlug;
        await foreach (var post in PostsAsync(postType, ct))
        {
            var externalId = $"{postType}:{post.Id}";
            var c = await db.Competitions.FirstOrDefaultAsync(x => x.Source == ContentSource.WordPress && x.ExternalId == externalId, ct);
            if (c is null)
            {
                var slug = Slug.From(post.Slug);
                if (await db.Competitions.AnyAsync(x => x.Slug == slug, ct)) slug = $"{slug}-{post.Id}";
                c = new Competition { Slug = slug, Source = ContentSource.WordPress, ExternalId = externalId };
                db.Competitions.Add(c);
            }
            c.Title = post.Title;
            c.ImageUrl = post.ImageUrl ?? c.ImageUrl;
            c.Url = post.Link;
            c.PublishedAt = post.PublishedAt;
            c.Description ??= Html.ToPlainText(post.ExcerptHtml);
            c.IsActive = post.Terms.Any(t => t.Slug == activeSlug);
        }
        await db.SaveChangesAsync(ct);
    }
}
