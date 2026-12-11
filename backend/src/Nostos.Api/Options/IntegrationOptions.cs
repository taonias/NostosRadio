namespace Nostos.Api.Options;

public sealed class StreamOptions
{
    public const string Section = "Integrations:Stream";

    public string LiveStreamUrl { get; set; } = "https://rdst.win:48051/";
    public string? LowBandwidthStreamUrl { get; set; }
    public string? HlsStreamUrl { get; set; }

    /// <summary>Icecast or None.</summary>
    public string MetadataProvider { get; set; } = "Icecast";
    public string? MetadataUrl { get; set; } = "https://rdst.win:48051/status-json.xsl";

    /// <summary>Icecast mount to read when the server hosts several (matched against the end of listenurl).</summary>
    public string? MountPoint { get; set; }

    public int PollSeconds { get; set; } = 15;
    public string TitleSeparator { get; set; } = " - ";

    /// <summary>Metadata titles that should not be stored as tracks (jingles, station IDs).</summary>
    public List<string> IgnoreTitles { get; set; } = [];
}

public sealed class SoundCloudOptions
{
    public const string Section = "Integrations:SoundCloud";

    public bool Enabled { get; set; }
    public string ClientId { get; set; } = "";
    public string ClientSecret { get; set; } = "";
    public string ApiBaseUrl { get; set; } = "https://api.soundcloud.com";
    public string TokenUrl { get; set; } = "https://secure.soundcloud.com/oauth/token";

    /// <summary>Accounts or playlists to import as episodes.</summary>
    public List<SoundCloudSource> Sources { get; set; } = [];

    public int SyncIntervalMinutes { get; set; } = 60;
    public int MaxTracksPerSource { get; set; } = 200;
}

public sealed class SoundCloudSource
{
    /// <summary>User or Playlist.</summary>
    public string Kind { get; set; } = "User";
    public string Id { get; set; } = "";

    /// <summary>Show that imported tracks belong to. Created if it does not exist.</summary>
    public string ShowSlug { get; set; } = "";
    public string? ShowTitle { get; set; }
}

public sealed class WordPressOptions
{
    public const string Section = "Integrations:WordPress";

    public bool Enabled { get; set; } = true;
    public string BaseUrl { get; set; } = "https://nostosradio.gr";
    public int SyncIntervalMinutes { get; set; } = 30;
    public int PageSize { get; set; } = 20;
    public int MaxPages { get; set; } = 3;

    /// <summary>Open each post page to find the embedded SoundCloud track (the REST API does not expose it).</summary>
    public bool ExtractAudioFromPage { get; set; } = true;

    /// <summary>Post type whose entries are imported as shows (empty to skip).</summary>
    public string? ShowsPostType { get; set; } = "producers";

    public List<WordPressEpisodeSource> EpisodeSources { get; set; } = [];

    /// <summary>Maps a WordPress taxonomy term slug to a show slug in the app.</summary>
    public Dictionary<string, string> ShowSlugMap { get; set; } = new();

    public string? EventsPostType { get; set; } = "events";
    public string? CompetitionsPostType { get; set; } = "competitions";
    public string CompetitionsActiveCategorySlug { get; set; } = "active";

    /// <summary>Only notify followers about episodes newer than this (avoids a flood on first import).</summary>
    public int NotifyNewEpisodesWithinHours { get; set; } = 48;
}

public sealed class WordPressEpisodeSource
{
    public string PostType { get; set; } = "";

    /// <summary>Episode, Podcast, Mixtape or Interview.</summary>
    public string Kind { get; set; } = "Episode";

    /// <summary>Taxonomy whose term identifies the show (e.g. "show", "podcast-categories").</summary>
    public string? ShowTaxonomy { get; set; }

    /// <summary>Show used when the post has no matching term.</summary>
    public string DefaultShowSlug { get; set; } = "";
    public string? DefaultShowTitle { get; set; }
}

public sealed class ExpoPushOptions
{
    public const string Section = "Integrations:ExpoPush";

    public bool Enabled { get; set; }

    /// <summary>Optional. Required only if "Enhanced push security" is on in the Expo project.</summary>
    public string? AccessToken { get; set; }

    public string SendUrl { get; set; } = "https://exp.host/--/api/v2/push/send";
    public string AndroidChannelId { get; set; } = "default";
}

public sealed class SmtpOptions
{
    public const string Section = "Integrations:Smtp";

    public bool Enabled { get; set; }
    public string Host { get; set; } = "";
    public int Port { get; set; } = 587;
    public bool UseStartTls { get; set; } = true;
    public string? Username { get; set; }
    public string? Password { get; set; }
    public string FromAddress { get; set; } = "no-reply@nostosradio.gr";
    public string FromName { get; set; } = "Nostos Radio 100.6";
}
