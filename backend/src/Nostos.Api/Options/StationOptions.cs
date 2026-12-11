namespace Nostos.Api.Options;

public sealed class StationOptions
{
    public const string Section = "Station";

    public string Name { get; set; } = "Nostos Radio 100.6";
    public string Frequency { get; set; } = "100.6 FM";
    public string City { get; set; } = "Athens";
    public string TimeZone { get; set; } = "Europe/Athens";
    public string WebsiteUrl { get; set; } = "https://nostosradio.gr";
    public string? ContactEmail { get; set; }
    public string? PrivacyPolicyUrl { get; set; }
    public string? TermsUrl { get; set; }
    public string? SupportUrl { get; set; }

    /// <summary>Shown in the schedule when no show is booked (automated rotation).</summary>
    public string FallbackShowTitle { get; set; } = "Nostos Mix";
    public string? FallbackShowSlug { get; set; } = "nostos-mix";

    public Dictionary<string, string> Socials { get; set; } = new();
}

public sealed class FeatureOptions
{
    public const string Section = "Features";

    public bool Chat { get; set; } = true;
    public bool TrackRequests { get; set; } = true;
    public bool Downloads { get; set; } = true;
    public bool Playlists { get; set; } = true;
    public bool Competitions { get; set; } = true;
    public bool Events { get; set; } = true;
    public bool Articles { get; set; } = true;
}

public sealed class AppOptions
{
    public const string Section = "App";

    public string MinimumVersionIos { get; set; } = "1.0.0";
    public string MinimumVersionAndroid { get; set; } = "1.0.0";
    public string? AppStoreUrl { get; set; }
    public string? PlayStoreUrl { get; set; }

    /// <summary>When set, the app shows this message as a banner (e.g. planned maintenance).</summary>
    public string? NoticeMessage { get; set; }
}

public sealed class ChatOptions
{
    public const string Section = "Chat";

    public int MaxMessageLength { get; set; } = 280;
    public int MessagesPerMinute { get; set; } = 6;
    public int HistorySize { get; set; } = 50;
    public int AutoHideReportThreshold { get; set; } = 3;
    public List<string> BlockedWords { get; set; } = [];
}

public sealed class SeedOptions
{
    public const string Section = "Seed";

    public bool Enabled { get; set; } = true;

    /// <summary>Adds sample episodes with public demo audio so the app can be tried before SoundCloud is configured.</summary>
    public bool DemoContent { get; set; }
}

public sealed class CorsOptions
{
    public const string Section = "Cors";

    public List<string> AllowedOrigins { get; set; } = [];
}
