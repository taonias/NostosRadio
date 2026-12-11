using System.Collections.Concurrent;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Nostos.Api.Auth;
using Nostos.Api.Common;
using Nostos.Api.Data;
using Nostos.Api.Domain;
using Nostos.Api.Options;
using Nostos.Api.Services;

namespace Nostos.Api.Chat;

public sealed record ChatMessageDto(Guid Id, Guid UserId, string DisplayName, string Text, Guid? ShowId, DateTimeOffset CreatedAt);

public sealed record ChatSendResult(bool Ok, string? Error, ChatMessageDto? Message);

public sealed class ModerationService(IOptionsMonitor<ChatOptions> options, TimeProvider clock)
{
    private readonly ConcurrentDictionary<Guid, Queue<DateTimeOffset>> _recent = new();

    /// <summary>Returns an error code, or null if the message may be posted.</summary>
    public string? Check(Guid userId, string text)
    {
        var o = options.CurrentValue;
        if (string.IsNullOrWhiteSpace(text)) return "empty";
        if (text.Length > o.MaxMessageLength) return "too_long";

        var normalized = SearchText.Normalize(text);
        if (o.BlockedWords.Any(w => w.Length > 0 && normalized.Contains(SearchText.Normalize(w), StringComparison.Ordinal)))
            return "blocked_word";

        var now = clock.GetUtcNow();
        var queue = _recent.GetOrAdd(userId, _ => new Queue<DateTimeOffset>());
        lock (queue)
        {
            while (queue.Count > 0 && queue.Peek() < now.AddMinutes(-1)) queue.Dequeue();
            if (queue.Count >= o.MessagesPerMinute) return "rate_limited";
            queue.Enqueue(now);
        }
        return null;
    }
}

/// <summary>
/// Live chat for the show on air. Anyone can connect and read; posting requires an account.
/// Server → client events: "message" (ChatMessageDto), "messageHidden" (id).
/// </summary>
public sealed class ChatHub(
    NostosDbContext db,
    ModerationService moderation,
    ScheduleService schedule,
    IOptionsMonitor<FeatureOptions> features) : Hub
{
    public const string Path = "/hubs/chat";

    [Authorize]
    public async Task<ChatSendResult> Send(string text)
    {
        if (!features.CurrentValue.Chat) return new ChatSendResult(false, "disabled", null);

        var userId = Context.User!.RequiredUserId();
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        if (user is null || user.IsBanned) return new ChatSendResult(false, "banned", null);

        text = text?.Trim() ?? "";
        if (moderation.Check(userId, text) is { } error) return new ChatSendResult(false, error, null);

        var (current, _) = await schedule.GetNowAsync();
        var message = new ChatMessage { UserId = userId, DisplayName = user.DisplayName, Text = text, ShowId = current?.ShowId };
        db.ChatMessages.Add(message);
        await db.SaveChangesAsync();

        var dto = new ChatMessageDto(message.Id, userId, message.DisplayName, message.Text, message.ShowId, message.CreatedAt);
        await Clients.All.SendAsync("message", dto);
        return new ChatSendResult(true, null, dto);
    }
}
