using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;
using Nostos.Api.Options;

namespace Nostos.Api.Integrations;

public sealed record WpTerm(string Taxonomy, string Slug, string Name);

public sealed record WpPost(
    long Id,
    string Slug,
    string Link,
    string Title,
    DateTimeOffset PublishedAt,
    string? ExcerptHtml,
    string? ImageUrl,
    IReadOnlyList<WpTerm> Terms);

public sealed record WpAudio(string? SoundCloudTrackId, string? SoundCloudSecretToken, string? AudioUrl);

/// <summary>Reads posts from the station website (WordPress REST API, custom post types included).</summary>
public sealed partial class WordPressClient(HttpClient http, IOptionsMonitor<WordPressOptions> options)
{
    public async Task<List<WpPost>> GetPostsAsync(string postType, int page, int perPage, CancellationToken ct)
    {
        var url = $"{options.CurrentValue.BaseUrl.TrimEnd('/')}/wp-json/wp/v2/{Uri.EscapeDataString(postType)}" +
                  $"?per_page={perPage}&page={page}&_embed=1&orderby=date&order=desc";
        using var response = await http.GetAsync(url, ct);
        if (response.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.NotFound) return [];
        response.EnsureSuccessStatusCode();

        await using var stream = await response.Content.ReadAsStreamAsync(ct);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
        var posts = new List<WpPost>();
        foreach (var p in doc.RootElement.EnumerateArray())
        {
            var dateGmt = p.TryGetProperty("date_gmt", out var d) && DateTime.TryParse(d.GetString(), out var parsed)
                ? new DateTimeOffset(DateTime.SpecifyKind(parsed, DateTimeKind.Utc))
                : DateTimeOffset.UtcNow;

            string? image = null;
            var terms = new List<WpTerm>();
            if (p.TryGetProperty("_embedded", out var embedded))
            {
                if (embedded.TryGetProperty("wp:featuredmedia", out var media) && media.ValueKind == JsonValueKind.Array)
                {
                    foreach (var m in media.EnumerateArray())
                    {
                        if (m.TryGetProperty("source_url", out var src)) { image = src.GetString(); break; }
                    }
                }
                if (embedded.TryGetProperty("wp:term", out var termGroups) && termGroups.ValueKind == JsonValueKind.Array)
                {
                    foreach (var group in termGroups.EnumerateArray())
                    {
                        if (group.ValueKind != JsonValueKind.Array) continue;
                        foreach (var t in group.EnumerateArray())
                        {
                            var taxonomy = t.TryGetProperty("taxonomy", out var tx) ? tx.GetString() : null;
                            var slug = t.TryGetProperty("slug", out var sl) ? sl.GetString() : null;
                            if (taxonomy is null || slug is null) continue;
                            var name = t.TryGetProperty("name", out var nm) ? WebUtility.HtmlDecode(nm.GetString() ?? slug) : slug;
                            terms.Add(new WpTerm(taxonomy, Uri.UnescapeDataString(slug), name));
                        }
                    }
                }
            }

            posts.Add(new WpPost(
                p.GetProperty("id").GetInt64(),
                Uri.UnescapeDataString(p.GetProperty("slug").GetString() ?? ""),
                p.GetProperty("link").GetString() ?? "",
                WebUtility.HtmlDecode(p.GetProperty("title").GetProperty("rendered").GetString() ?? "").Trim(),
                dateGmt,
                p.TryGetProperty("excerpt", out var ex) && ex.TryGetProperty("rendered", out var exr) ? exr.GetString() : null,
                image,
                terms));
        }
        return posts;
    }

    /// <summary>Finds the SoundCloud track (or a direct audio file) embedded in a post page.</summary>
    public async Task<WpAudio?> ExtractAudioAsync(string pageUrl, CancellationToken ct)
    {
        var html = WebUtility.HtmlDecode(await http.GetStringAsync(pageUrl, ct));
        var decoded = Uri.UnescapeDataString(html);

        var track = SoundCloudTrack().Match(decoded);
        if (track.Success)
        {
            var tail = decoded.Substring(track.Index, Math.Min(600, decoded.Length - track.Index));
            var secret = SecretToken().Match(tail);
            return new WpAudio(track.Groups[1].Value, secret.Success ? secret.Groups[1].Value : null, null);
        }

        var mp3 = AudioFile().Match(html);
        return mp3.Success ? new WpAudio(null, null, mp3.Value) : null;
    }

    [GeneratedRegex(@"api\.soundcloud\.com/tracks/(\d+)")]
    private static partial Regex SoundCloudTrack();

    [GeneratedRegex(@"secret_token=([A-Za-z0-9_-]+)")]
    private static partial Regex SecretToken();

    [GeneratedRegex(@"https://[^""'\s<>]+\.(?:mp3|m4a|aac)(?:\?[^""'\s<>]*)?", RegexOptions.IgnoreCase)]
    private static partial Regex AudioFile();
}
