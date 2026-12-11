using Microsoft.EntityFrameworkCore;
using Nostos.Api.Domain;

namespace Nostos.Api.Data;

public sealed class NostosDbContext(DbContextOptions<NostosDbContext> options) : DbContext(options)
{
    public DbSet<Tag> Tags => Set<Tag>();
    public DbSet<Presenter> Presenters => Set<Presenter>();
    public DbSet<Show> Shows => Set<Show>();
    public DbSet<ScheduleSlot> ScheduleSlots => Set<ScheduleSlot>();
    public DbSet<ScheduleOverride> ScheduleOverrides => Set<ScheduleOverride>();
    public DbSet<Episode> Episodes => Set<Episode>();
    public DbSet<TrackEntry> Tracks => Set<TrackEntry>();
    public DbSet<LivePlay> LivePlays => Set<LivePlay>();
    public DbSet<Collection> Collections => Set<Collection>();
    public DbSet<CollectionItem> CollectionItems => Set<CollectionItem>();
    public DbSet<EditorialPick> Picks => Set<EditorialPick>();
    public DbSet<Competition> Competitions => Set<Competition>();
    public DbSet<CompetitionEntry> CompetitionEntries => Set<CompetitionEntry>();
    public DbSet<StationEvent> Events => Set<StationEvent>();

    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<EmailLoginCode> EmailLoginCodes => Set<EmailLoginCode>();
    public DbSet<ShowFollow> Follows => Set<ShowFollow>();
    public DbSet<EpisodeLike> Likes => Set<EpisodeLike>();
    public DbSet<SavedTrack> SavedTracks => Set<SavedTrack>();
    public DbSet<Playlist> Playlists => Set<Playlist>();
    public DbSet<PlaylistItem> PlaylistItems => Set<PlaylistItem>();
    public DbSet<ListeningProgress> Progress => Set<ListeningProgress>();
    public DbSet<ShowReminder> Reminders => Set<ShowReminder>();
    public DbSet<Device> Devices => Set<Device>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<NotificationRead> NotificationReads => Set<NotificationRead>();
    public DbSet<NotificationLog> NotificationLogs => Set<NotificationLog>();

    public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();
    public DbSet<ChatReport> ChatReports => Set<ChatReport>();
    public DbSet<UserBlock> UserBlocks => Set<UserBlock>();
    public DbSet<TrackRequest> TrackRequests => Set<TrackRequest>();

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        configurationBuilder.Properties<Enum>().HaveConversion<string>().HaveMaxLength(32);
    }

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.HasPostgresExtension("pg_trgm");

        b.Entity<Tag>(e =>
        {
            e.HasIndex(x => x.Slug).IsUnique();
            e.Property(x => x.Slug).HasMaxLength(80);
            e.Property(x => x.NameEn).HasMaxLength(80);
            e.Property(x => x.NameEl).HasMaxLength(80);
        });

        b.Entity<Presenter>(e =>
        {
            e.HasIndex(x => x.Slug).IsUnique();
            e.Property(x => x.Slug).HasMaxLength(160);
            e.Property(x => x.Name).HasMaxLength(160);
            Trigram(e.HasIndex(x => x.SearchText));
        });

        b.Entity<Show>(e =>
        {
            e.HasIndex(x => x.Slug).IsUnique();
            e.Property(x => x.Slug).HasMaxLength(160);
            e.Property(x => x.Title).HasMaxLength(200);
            e.HasIndex(x => new { x.Source, x.ExternalId });
            e.HasMany(x => x.Presenters).WithMany(x => x.Shows).UsingEntity("ShowPresenters");
            e.HasMany(x => x.Tags).WithMany(x => x.Shows).UsingEntity("ShowTags");
            Trigram(e.HasIndex(x => x.SearchText));
        });

        b.Entity<ScheduleSlot>(e =>
        {
            e.HasOne(x => x.Show).WithMany(x => x.Slots).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ScheduleOverride>(e =>
        {
            e.HasIndex(x => new { x.StartsAt, x.EndsAt });
            e.HasOne(x => x.Show).WithMany().OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Episode>(e =>
        {
            e.HasIndex(x => x.Slug).IsUnique();
            e.Property(x => x.Slug).HasMaxLength(220);
            e.Property(x => x.Title).HasMaxLength(300);
            e.HasIndex(x => new { x.Source, x.ExternalId }).IsUnique().HasFilter("\"ExternalId\" IS NOT NULL");
            e.HasIndex(x => new { x.ShowId, x.PublishedAt });
            e.HasIndex(x => x.PublishedAt);
            e.HasOne(x => x.Show).WithMany(x => x.Episodes).OnDelete(DeleteBehavior.Cascade);
            e.HasMany(x => x.Tags).WithMany(x => x.Episodes).UsingEntity("EpisodeTags");
            e.HasMany(x => x.Tracks).WithOne().HasForeignKey(x => x.EpisodeId).OnDelete(DeleteBehavior.Cascade);
            Trigram(e.HasIndex(x => x.SearchText));
        });

        b.Entity<TrackEntry>(e =>
        {
            e.HasIndex(x => new { x.EpisodeId, x.Position });
            Trigram(e.HasIndex(x => x.SearchText));
        });

        b.Entity<LivePlay>(e => e.HasIndex(x => x.PlayedAt));

        b.Entity<Collection>(e => e.HasIndex(x => x.Slug).IsUnique());
        b.Entity<CollectionItem>(e =>
        {
            e.HasKey(x => new { x.CollectionId, x.EpisodeId });
            e.HasOne<Collection>().WithMany(x => x.Items).HasForeignKey(x => x.CollectionId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Episode).WithMany().OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Competition>(e =>
        {
            e.HasIndex(x => x.Slug).IsUnique();
            e.HasIndex(x => new { x.Source, x.ExternalId });
            e.HasMany(x => x.Entries).WithOne().HasForeignKey(x => x.CompetitionId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<CompetitionEntry>(e =>
        {
            e.HasIndex(x => new { x.CompetitionId, x.UserId }).IsUnique();
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<StationEvent>(e =>
        {
            e.HasIndex(x => x.Slug).IsUnique();
            e.HasIndex(x => new { x.Source, x.ExternalId });
        });

        b.Entity<AppUser>(e =>
        {
            e.HasIndex(x => x.Email).IsUnique().HasFilter("\"Email\" IS NOT NULL");
            e.HasIndex(x => x.AppleSubject).IsUnique().HasFilter("\"AppleSubject\" IS NOT NULL");
            e.HasIndex(x => x.GoogleSubject).IsUnique().HasFilter("\"GoogleSubject\" IS NOT NULL");
            e.Property(x => x.Email).HasMaxLength(320);
            e.Property(x => x.DisplayName).HasMaxLength(60);
            e.Property(x => x.Language).HasMaxLength(8);
            e.OwnsOne(x => x.Notifications);
        });

        b.Entity<RefreshToken>(e =>
        {
            e.HasIndex(x => x.TokenHash).IsUnique();
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<EmailLoginCode>(e => e.HasIndex(x => new { x.Email, x.CreatedAt }));

        UserOwned<ShowFollow>(b).HasKey(x => new { x.UserId, x.ShowId });
        b.Entity<ShowFollow>().HasOne(x => x.Show).WithMany().OnDelete(DeleteBehavior.Cascade);

        UserOwned<EpisodeLike>(b).HasKey(x => new { x.UserId, x.EpisodeId });
        b.Entity<EpisodeLike>().HasOne(x => x.Episode).WithMany().OnDelete(DeleteBehavior.Cascade);

        UserOwned<SavedTrack>(b).HasIndex(x => new { x.UserId, x.CreatedAt });

        UserOwned<Playlist>(b).HasMany(x => x.Items).WithOne().HasForeignKey(x => x.PlaylistId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<PlaylistItem>(e =>
        {
            e.HasKey(x => new { x.PlaylistId, x.EpisodeId });
            e.HasOne(x => x.Episode).WithMany().OnDelete(DeleteBehavior.Cascade);
        });

        UserOwned<ListeningProgress>(b).HasKey(x => new { x.UserId, x.EpisodeId });
        b.Entity<ListeningProgress>().HasOne(x => x.Episode).WithMany().OnDelete(DeleteBehavior.Cascade);
        b.Entity<ListeningProgress>().HasIndex(x => new { x.UserId, x.UpdatedAt });

        UserOwned<ShowReminder>(b).HasIndex(x => new { x.UserId, x.ShowId }).IsUnique();
        b.Entity<ShowReminder>().HasOne(x => x.Show).WithMany().OnDelete(DeleteBehavior.Cascade);

        b.Entity<Device>(e =>
        {
            e.HasIndex(x => x.PushToken).IsUnique();
            e.HasIndex(x => x.UserId);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Notification>(e =>
        {
            e.HasIndex(x => new { x.UserId, x.CreatedAt });
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        UserOwned<NotificationRead>(b).HasKey(x => new { x.UserId, x.NotificationId });
        b.Entity<NotificationRead>().HasOne<Notification>().WithMany().HasForeignKey(x => x.NotificationId).OnDelete(DeleteBehavior.Cascade);

        b.Entity<NotificationLog>(e =>
        {
            e.HasKey(x => x.Key);
            e.Property(x => x.Key).HasMaxLength(200);
        });

        UserOwned<ChatMessage>(b).HasIndex(x => x.CreatedAt);
        b.Entity<ChatMessage>().Property(x => x.Text).HasMaxLength(1000);

        b.Entity<ChatReport>(e =>
        {
            e.HasIndex(x => new { x.MessageId, x.ReporterId }).IsUnique();
            e.HasOne(x => x.Message).WithMany().HasForeignKey(x => x.MessageId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.ReporterId).OnDelete(DeleteBehavior.Cascade);
        });

        UserOwned<UserBlock>(b).HasKey(x => new { x.UserId, x.BlockedUserId });
        b.Entity<UserBlock>().HasOne<AppUser>().WithMany().HasForeignKey(x => x.BlockedUserId).OnDelete(DeleteBehavior.Cascade);

        UserOwned<TrackRequest>(b).HasIndex(x => new { x.ShowId, x.CreatedAt });
        b.Entity<TrackRequest>().HasOne(x => x.Show).WithMany().OnDelete(DeleteBehavior.Cascade);
    }

    private static void Trigram<T>(Microsoft.EntityFrameworkCore.Metadata.Builders.IndexBuilder<T> index) =>
        index.HasMethod("gin").HasOperators("gin_trgm_ops");

    /// <summary>Rows owned by a user are deleted with the account (store requirement: in-app account deletion).</summary>
    private static Microsoft.EntityFrameworkCore.Metadata.Builders.EntityTypeBuilder<T> UserOwned<T>(ModelBuilder b) where T : class
    {
        var e = b.Entity<T>();
        e.HasOne<AppUser>().WithMany().HasForeignKey("UserId").OnDelete(DeleteBehavior.Cascade);
        return e;
    }
}
