using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using Nostos.Api.Options;

namespace Nostos.Api.Integrations;

public sealed record SoundCloudTrack(
    [property: JsonPropertyName("id")] long Id,
    [property: JsonPropertyName("title")] string Title,
    [property: JsonPropertyName("description")] string? Description,
    [property: JsonPropertyName("artwork_url")] string? ArtworkUrl,
    [property: JsonPropertyName("duration")] long DurationMs,
    [property: JsonPropertyName("created_at")] string? CreatedAt,
    [property: JsonPropertyName("permalink_url")] string? PermalinkUrl,
    [property: JsonPropertyName("genre")] string? Genre,
    [property: JsonPropertyName("secret_token")] string? SecretToken,
    [property: JsonPropertyName("streamable")] bool? Streamable);

public sealed record SoundCloudStreams(
    [property: JsonPropertyName("http_mp3_128_url")] string? HttpMp3,
    [property: JsonPropertyName("hls_mp3_128_url")] string? HlsMp3,
    [property: JsonPropertyName("hls_aac_160_url")] string? HlsAac,
    [property: JsonPropertyName("preview_mp3_128_url")] string? Preview);

/// <summary>
/// SoundCloud public API with the client-credentials flow
/// (https://developers.soundcloud.com/docs/api/guide). Requires an approved SoundCloud app.
/// </summary>
public sealed class SoundCloudClient(HttpClient http, IOptionsMonitor<SoundCloudOptions> options, TimeProvider clock)
{
    // Typed HttpClients are transient, so the access token is cached per process.
    private static readonly SemaphoreSlim _tokenLock = new(1, 1);
    private static string? _token;
    private static DateTimeOffset _tokenExpires;

    public bool IsConfigured =>
        options.CurrentValue is { Enabled: true, ClientId.Length: > 0, ClientSecret.Length: > 0 };

    public async Task<SoundCloudStreams?> GetStreamsAsync(string trackId, string? secretToken, CancellationToken ct)
    {
        var path = $"/tracks/{Uri.EscapeDataString(trackId)}/streams";
        if (!string.IsNullOrEmpty(secretToken)) path += $"?secret_token={Uri.EscapeDataString(secretToken)}";
        return await GetAsync<SoundCloudStreams>(path, ct);
    }

    public async Task<List<SoundCloudTrack>> GetUserTracksAsync(string userId, int max, CancellationToken ct)
    {
        var result = new List<SoundCloudTrack>();
        string? next = $"/users/{Uri.EscapeDataString(userId)}/tracks?limit=50&linked_partitioning=true";
        while (next is not null && result.Count < max)
        {
            var page = await GetAsync<Page>(next, ct);
            if (page is null) break;
            result.AddRange(page.Collection);
            next = page.NextHref;
        }
        return result.Take(max).ToList();
    }

    public async Task<List<SoundCloudTrack>> GetPlaylistTracksAsync(string playlistId, CancellationToken ct)
    {
        var playlist = await GetAsync<PlaylistResponse>($"/playlists/{Uri.EscapeDataString(playlistId)}?show_tracks=true", ct);
        return playlist?.Tracks ?? [];
    }

    private async Task<T?> GetAsync<T>(string pathOrUrl, CancellationToken ct)
    {
        var o = options.CurrentValue;
        var url = pathOrUrl.StartsWith("http", StringComparison.OrdinalIgnoreCase) ? pathOrUrl : o.ApiBaseUrl.TrimEnd('/') + pathOrUrl;
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("OAuth", await GetTokenAsync(ct));
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json; charset=utf-8"));
        using var response = await http.SendAsync(request, ct);
        if (response.StatusCode == System.Net.HttpStatusCode.NotFound) return default;
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<T>(ct);
    }

    private async Task<string> GetTokenAsync(CancellationToken ct)
    {
        if (_token is not null && clock.GetUtcNow() < _tokenExpires) return _token;
        await _tokenLock.WaitAsync(ct);
        try
        {
            if (_token is not null && clock.GetUtcNow() < _tokenExpires) return _token;
            var o = options.CurrentValue;
            using var request = new HttpRequestMessage(HttpMethod.Post, o.TokenUrl)
            {
                Content = new FormUrlEncodedContent(new Dictionary<string, string> { ["grant_type"] = "client_credentials" }),
            };
            request.Headers.Authorization = new AuthenticationHeaderValue("Basic",
                Convert.ToBase64String(Encoding.UTF8.GetBytes($"{o.ClientId}:{o.ClientSecret}")));
            using var response = await http.SendAsync(request, ct);
            response.EnsureSuccessStatusCode();
            using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
            _token = doc.RootElement.GetProperty("access_token").GetString()!;
            var expiresIn = doc.RootElement.TryGetProperty("expires_in", out var e) && e.TryGetInt32(out var s) ? s : 3600;
            _tokenExpires = clock.GetUtcNow().AddSeconds(Math.Max(60, expiresIn - 120));
            return _token;
        }
        finally
        {
            _tokenLock.Release();
        }
    }

    private sealed record Page(
        [property: JsonPropertyName("collection")] List<SoundCloudTrack> Collection,
        [property: JsonPropertyName("next_href")] string? NextHref);

    private sealed record PlaylistResponse([property: JsonPropertyName("tracks")] List<SoundCloudTrack>? Tracks);
}
