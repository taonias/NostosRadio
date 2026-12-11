using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using Nostos.Api.Options;

namespace Nostos.Api.Integrations;

public sealed record PushMessage(string To, string Title, string Body, string? DeepLink);

/// <summary>Expo Push Service: one API in front of APNs (iOS) and FCM (Android).</summary>
public sealed class ExpoPushClient(HttpClient http, IOptionsMonitor<ExpoPushOptions> options, ILogger<ExpoPushClient> logger)
{
    private const int BatchSize = 100;

    /// <summary>Sends the messages and returns tokens that are no longer registered (to be removed).</summary>
    public async Task<IReadOnlyList<string>> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken ct)
    {
        var o = options.CurrentValue;
        if (!o.Enabled || messages.Count == 0) return [];

        var invalid = new List<string>();
        foreach (var batch in messages.Chunk(BatchSize))
        {
            var payload = batch.Select(m => new ExpoMessage(
                m.To, m.Title, m.Body, "default", o.AndroidChannelId,
                m.DeepLink is null ? null : new Dictionary<string, string> { ["url"] = m.DeepLink })).ToList();

            using var request = new HttpRequestMessage(HttpMethod.Post, o.SendUrl) { Content = JsonContent.Create(payload) };
            request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
            if (!string.IsNullOrEmpty(o.AccessToken))
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", o.AccessToken);

            try
            {
                using var response = await http.SendAsync(request, ct);
                var body = await response.Content.ReadAsStringAsync(ct);
                if (!response.IsSuccessStatusCode)
                {
                    logger.LogWarning("Expo push failed with {Status}: {Body}", (int)response.StatusCode, body);
                    continue;
                }

                using var doc = JsonDocument.Parse(body);
                if (!doc.RootElement.TryGetProperty("data", out var tickets) || tickets.ValueKind != JsonValueKind.Array) continue;
                var i = 0;
                foreach (var ticket in tickets.EnumerateArray())
                {
                    if (ticket.TryGetProperty("status", out var status) && status.GetString() == "error" &&
                        ticket.TryGetProperty("details", out var details) &&
                        details.TryGetProperty("error", out var error) && error.GetString() == "DeviceNotRegistered" &&
                        i < batch.Length)
                    {
                        invalid.Add(batch[i].To);
                    }
                    i++;
                }
            }
            catch (HttpRequestException ex)
            {
                logger.LogWarning(ex, "Expo push request failed");
            }
        }
        return invalid;
    }

    private sealed record ExpoMessage(
        [property: JsonPropertyName("to")] string To,
        [property: JsonPropertyName("title")] string Title,
        [property: JsonPropertyName("body")] string Body,
        [property: JsonPropertyName("sound")] string Sound,
        [property: JsonPropertyName("channelId")] string ChannelId,
        [property: JsonPropertyName("data"), JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] Dictionary<string, string>? Data);
}
