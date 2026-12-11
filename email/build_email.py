# -*- coding: utf-8 -*-
"""Builds the requirements-meeting email (Outlook .eml draft with inline screenshots, HTML preview, plain text)."""
import html
import io
import pathlib
from email.message import EmailMessage

from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
PNG_DIR = ROOT / "mockups" / "png"
LOGO = ROOT / "mockups" / "assets" / "logo.png"
IMG_DIR = HERE / "images"

RED, DARK, GREY = "#ED2227", "#1F2124", "#2E3233"
SUBJECT = "Nostos Radio 100.6 mobile app: requirements meeting pre-read (screens, features and decisions)"

# Priority = proposed MoSCoW for discussion: M = Must, S = Should, C = Could
# Each screen: (slug, prefix, title, phase, purpose, [(requirement, priority)], [decisions needed])
SCREENS = [
    ("01-splash", "SPL", "Launch / Splash", "MVP",
     "Brand moment while the app initialises.",
     [("Show the logo and the \"Listen Live · On Demand\" tagline during start-up.", "M"),
      ("Load remote config, the current schedule and stream metadata in the background; fall back to the last cached schedule when offline.", "S"),
      ("Use the native OS launch screen so the first frame is instant; keep the branded splash under 2 seconds.", "S")],
     ["Is a forced-update / maintenance-mode check required at launch?"]),

    ("02-onboarding-genres", "ONB", "Onboarding: genre picker", "MVP (optional)",
     "Lightweight personalisation on first launch.",
     [("Let the user skip onboarding at any step.", "M"),
      ("Multi-select genres that rank \"Up next\" and Discover; stored on the device for guests.", "S"),
      ("Progress indicator for three steps: genres, follow shows, notifications.", "S"),
      ("Ask for notification permission in context (for example after the first follow), not on first launch.", "S"),
      ("Allow genre preferences to be changed later in Settings.", "M")],
     ["Is personalisation worth including in v1, given the programming is curated by the station's producers?"]),

    ("03-sign-in", "AUTH", "Sign in / Create account", "MVP",
     "Optional account for sync, follows and community features.",
     [("Guest listening: live stream and on-demand playback need no account.", "M"),
      ("Sign in with Apple, Google and email (Sign in with Apple is mandatory on iOS when other social logins are offered).", "M"),
      ("Require an account only for follows, cross-device sync, chat and competitions.", "S"),
      ("Link Terms and Privacy Policy and record the consent version accepted.", "M"),
      ("Email sign-in that works with password managers or magic links.", "S")],
     ["Identity provider: managed service (e.g. Firebase Auth, Auth0) or the website's existing user base?"]),

    ("04-home-live", "HOME", "Home / Live hub", "MVP",
     "Landing screen that gets the user to live audio in one tap.",
     [("Live-now hero: LIVE badge, show title, host, time slot and one-tap play.", "M"),
      ("Show the current listener count.", "C"),
      ("\"Up next\" carousel driven by the schedule.", "M"),
      ("\"Recently played\" with resume position for on-demand episodes.", "S"),
      ("Search and notifications shortcuts in the header.", "S"),
      ("Persistent mini player above the tab bar on every tab; tap to expand.", "M"),
      ("Five-tab navigation: Live, Schedule, Discover, Library, Profile.", "M")],
     ["Should the listener count be public? It needs stream analytics and a policy on low numbers."]),

    ("05-live-player", "LIVE", "Live player (full screen)", "MVP",
     "Core listening experience for the live broadcast.",
     [("Play/pause the live stream with background audio and lock-screen controls.", "M"),
      ("Now-playing metadata: show, host and current track (artist and title) where available.", "M"),
      ("Now / Next cards from the schedule, updating automatically at show changes.", "M"),
      ("Handle audio interruptions (calls, other apps, headphones unplugged, Bluetooth, CarPlay) with clear auto-resume rules.", "M"),
      ("Auto-reconnect with back-off when the network changes (Wi-Fi to cellular).", "M"),
      ("Favourite the show, share a \"listen live\" link, open the sleep timer, cast / AirPlay.", "S"),
      ("Timeshift: rewind within the current show (for example the last 30 to 60 minutes).", "C"),
      ("Show the stream quality in use and an entry point to chat.", "C")],
     ["Streaming technology (Icecast/Shoutcast or HLS), bitrates and any DVR window for timeshift.",
      "Where does track metadata come from (playout system, manual entry, automatic recognition)?"]),

    ("06-schedule", "SCH", "Schedule (weekly guide)", "MVP",
     "Know what is on now and later, and get reminded.",
     [("Weekly schedule with a day selector, defaulting to today.", "M"),
      ("Show times in the user's local time zone and state the station time (Athens).", "M"),
      ("Highlight the live show with progress; dim finished shows.", "M"),
      ("Tap a slot to open the show page; past slots link to the archive when one exists.", "S"),
      ("\"Remind me\" bell per upcoming show, creating a local or push reminder.", "S"),
      ("Reflect last-minute schedule changes quickly (push, or refresh on open).", "S"),
      ("Genre tags and filter by genre or followed shows.", "C")],
     ["What is the schedule's source today (website, calendar, playout system) and who maintains it?"]),

    ("07-show-detail", "SHOW", "Show detail", "MVP",
     "Everything about one programme, including its archive.",
     [("Cover art, host(s), genres, regular time slot and description.", "M"),
      ("Episode archive list with date, duration and play.", "M"),
      ("Follow a show (account required) to get live and new-episode alerts.", "S"),
      ("\"Remind me\" for the next broadcast.", "S"),
      ("Tabs: Episodes, About, Tracklist.", "S"),
      ("Share a link to the show.", "S"),
      ("Per-episode download for offline listening.", "C")],
     ["Which shows publish archives, and what do the rights allow for on-demand and downloads?"]),

    ("08-episode-player", "EP", "On-demand episode player", "MVP",
     "Playback of recorded shows, interviews and mixes.",
     [("Play/pause, scrubber, elapsed and remaining time.", "M"),
      ("Skip back 15 s / forward 30 s, also from headset and lock screen.", "M"),
      ("Playback speed 0.75x to 2x.", "S"),
      ("Resume where the user left off; synced for signed-in users.", "S"),
      ("Sleep timer, download, share and add to queue from the player.", "S"),
      ("Chapters / tracklist jump points when the metadata exists.", "C")],
     ["Can the content team supply chapter markers, or are they out of scope?"]),

    ("09-discover", "DISC", "Discover / Browse", "MVP",
     "Browse content beyond what is live right now.",
     [("Search entry point at the top.", "M"),
      ("Editor's picks managed in the CMS (features, takeovers, new series).", "S"),
      ("Browse by genre tiles.", "S"),
      ("\"New this week\" list.", "S"),
      ("Align sections with the website: Interviews, 100.6 Takeover, Nostos Mix, Producers, Events, Competitions.", "S"),
      ("Mood chips (Focus, Late night, Sunday slow) mapped to content tags.", "C"),
      ("City channels row, only if more than one channel or stream exists.", "C")],
     ["Final information architecture: mirror the website's sections, or the genre / mood model shown in the mock?"]),

    ("10-search", "SRCH", "Search", "MVP",
     "Find shows, episodes, tracks and hosts quickly.",
     [("Free-text search across shows, episodes, tracks and hosts.", "M"),
      ("Greek and Latin input treated equivalently (accents, diacritics, transliteration where feasible).", "M"),
      ("No-results state with suggestions.", "M"),
      ("Filter tabs: All, Shows, Episodes, Tracks, Hosts.", "S"),
      ("Play, follow or save straight from a result row.", "S"),
      ("Recent and trending searches on the empty state.", "C")],
     ["Search backend: reuse the website's search or a hosted search service (e.g. Algolia, Typesense)?"]),

    ("11-tracklist", "TRK", "Show tracklist", "Phase 2",
     "What was played, with ways to save and follow up.",
     [("Timestamped tracklist for each show, live and archived.", "S"),
      ("Highlight the track currently playing.", "S"),
      ("Show whether a track was entered by the producer or identified automatically.", "S"),
      ("Like a track (account required) and add it to a personal playlist.", "C"),
      ("Open a track in Spotify, Apple Music, YouTube Music or Bandcamp through deep links.", "C"),
      ("Share or save the full tracklist.", "C")],
     ["Who produces and maintains tracklist data? Are there rights implications in linking out?"]),

    ("12-library", "LIB", "Library", "Phase 2",
     "Personal collection: followed shows, likes, downloads, history.",
     [("Tabs: Shows (followed), Liked, Downloads, History.", "S"),
      ("\"Continue listening\" card with progress.", "S"),
      ("Guests store data on the device; signed-in users sync across devices.", "S"),
      ("Saved shows grid.", "S"),
      ("Personal playlists: create, rename, delete.", "C")],
     ["What exactly must sync across devices (follows, likes, history, playlists)?"]),

    ("13-downloads", "DL", "Downloads / Offline", "Phase 2",
     "Listen to episodes without a connection.",
     [("Download episodes and show state: queued, downloading with %, paused, done.", "S"),
      ("Storage used versus limit and per-item delete.", "S"),
      ("Wi-Fi-only downloads, on by default.", "S"),
      ("Resume interrupted downloads.", "S"),
      ("Auto-download new episodes of followed shows.", "C"),
      ("Option to delete episodes after playing.", "C")],
     ["Is offline listening allowed under the rights agreements? Are DRM or expiry rules needed?"]),

    ("14-queue-sheet", "Q", "Queue / Up next (bottom sheet)", "Phase 2",
     "Line up on-demand content.",
     [("Queue of upcoming items with reorder, remove and clear.", "C"),
      ("Autoplay recorded shows after the live show or the current episode.", "S"),
      ("\"Add to queue\" from any episode row.", "C")],
     []),

    ("15-sleep-timer-sheet", "SLP", "Sleep timer (bottom sheet)", "MVP",
     "Stop playback automatically at night.",
     [("Presets: 5, 15, 30, 45 and 60 minutes.", "S"),
      ("\"End of show\" option, using the schedule's end time.", "S"),
      ("Remaining time shown on the player.", "S"),
      ("Fade volume out over the last 30 seconds.", "C"),
      ("Pause when Bluetooth or headphones disconnect.", "C")],
     []),

    ("16-live-chat", "CHAT", "Show chat and track requests", "Phase 2",
     "Community around the live show.",
     [("Per-show live chat with online count.", "C"),
      ("Pinned now-playing strip and message reactions.", "C"),
      ("\"Request a track\" routed to the show's producer.", "C"),
      ("Moderation: report, block, profanity filter, rate limiting and moderator tools (mandatory if chat ships).", "M"),
      ("Account required to post, with display-name rules.", "S")],
     ["Build or buy (e.g. Stream, Sendbird)? Who moderates, and when?",
      "Child-safety and GDPR implications of user-generated content."]),

    ("17-notifications", "NOTIF", "Notifications and reminders", "MVP",
     "Timely, controllable alerts.",
     [("Per-type toggles, quiet hours, and respect for the OS permission state.", "M"),
      ("Live-now alert for followed shows.", "S"),
      ("Show reminders set from the schedule or show page.", "S"),
      ("New episode available and download finished.", "S"),
      ("Schedule-change notices.", "S"),
      ("Competition and event announcements.", "C"),
      ("In-app inbox with \"Mark all read\".", "C")],
     ["Push provider (FCM / APNs / OneSignal) and who may send campaigns?"]),

    ("18-profile", "PROF", "Profile and membership", "MVP",
     "Account hub.",
     [("Sign out, and delete the account and data inside the app (App Store requirement when accounts exist).", "M"),
      ("Name, avatar and member info.", "S"),
      ("Competitions and events promo card linking to those sections.", "S"),
      ("Listening history; edit profile; help and feedback.", "S"),
      ("Listening stats (hours, shows followed, downloads) and connected devices.", "C")],
     ["Competition entry: native form in the app, or link out to the website?"]),

    ("19-settings", "SET", "Settings", "MVP",
     "Playback, data, appearance, accessibility and devices.",
     [("Accessibility: honour system text size and reduce-motion, screen-reader labels, WCAG 2.2 AA contrast.", "M"),
      ("Language (Greek / English), about, legal and app version.", "M"),
      ("Stream quality (Auto / Standard / High) and data saver on cellular.", "S"),
      ("Autoplay recorded shows; transcripts where available.", "S"),
      ("CarPlay / Android Auto and Chromecast / AirPlay.", "S"),
      ("Theme: dark by default, with system or light as options; crossfade for on-demand.", "C")],
     ["Is a light theme needed, given the dark brand look on the website?"]),

    ("20-lock-screen-widgets", "LOCK", "Lock screen, Live Activity and widgets", "MVP (widgets Phase 2)",
     "Control audio without opening the app.",
     [("System media controls (lock screen, notification shade, Control Center) with artwork and metadata.", "M"),
      ("Show-reminder notifications on the lock screen.", "S"),
      ("iOS Live Activity / Dynamic Island for the live show.", "C"),
      ("Home-screen widgets: small \"Live now\" and medium \"Up next\".", "C")],
     ["Minimum iOS / Android versions (Live Activities and widgets need recent OS levels)?"]),

    ("21-edge-states", "STATE", "Edge states: offline, empty, error", "MVP",
     "Predictable behaviour when things go wrong.",
     [("Offline banner that explains downloads are still available, with retry.", "M"),
      ("Empty states for Library and Search with a clear call to action.", "M"),
      ("Stream interruption: message, automatic retry, manual \"Retry now\".", "M"),
      ("Friendly, non-blaming copy in Greek and English; technical codes go to logs.", "S")],
     []),
]

CROSS_CUTTING = [
    ("Platforms", "iOS and Android. Decision needed: native (Swift / Kotlin) or cross-platform (Flutter / React Native)."),
    ("Performance", "Proposed targets: first audio in under 3 s on 4G; reconnect in under 5 s; efficient background playback to protect battery."),
    ("Accessibility", "WCAG 2.2 AA, VoiceOver / TalkBack, system text scaling, reduce motion. Note: white text on the brand red #ED2227 is about 4.3:1, slightly under 4.5:1. Options are bold or large text, or a slightly darker red for buttons."),
    ("Localisation", "Greek and English from day one (content on the website is largely Greek); time zone handling for the schedule."),
    ("Privacy and compliance", "GDPR / ePrivacy consent for analytics and notifications; in-app account deletion; policy for user-generated content."),
    ("Content and rights", "Licensing for live streaming, on-demand, downloads and linking to third-party music services."),
    ("Analytics", "Consent-based: listening minutes, unique listeners, retention, feature usage."),
    ("Operations", "Crash and performance monitoring, remote config and feature flags, CMS roles for the programming team."),
    ("Integration", "The website appears to run on WordPress with Elementor and the Sonaar audio plugin (seen in its public CSS). To be confirmed with the web team; if correct, shows and episodes may be reusable through its API."),
]

DECISIONS = [
    "MVP scope and phasing (proposal under \"Proposed release plan at a glance\").",
    "Streaming stack, bitrates and whether timeshift is in scope.",
    "Source of truth for schedule, shows, episodes, tracklists and who maintains them.",
    "Whether an account is needed at all in v1, and the identity provider.",
    "On-demand and download rights; any restrictions or expiry.",
    "Chat and track requests: build or buy, moderation model, or defer.",
    "Languages at launch (Greek, English) and content translation workflow.",
    "Platforms, minimum OS versions, native versus cross-platform.",
    "Monetisation: sponsorship, advertising or donations, if any.",
    "Analytics, consent flow and push notification provider.",
    "Timeline, budget and owners for design, build and content.",
]

AGENDA = [
    ("10 min", "Vision, audience and success measures"),
    ("30 min", "Walkthrough of MVP screens 01 to 10, 15, 17 to 21"),
    ("15 min", "Phase 2 screens: 11 to 14 and 16"),
    ("20 min", "Cross-cutting requirements and decisions"),
    ("5 min", "Next steps and owners"),
]

PRI_STYLE = {
    "M": ("Must", RED, "#FFFFFF"),
    "S": ("Should", GREY, "#FFFFFF"),
    "C": ("Could", "#E3E5E6", "#333639"),
}
FONT = "font-family:'Segoe UI',Arial,Helvetica,sans-serif;"


def esc(s):
    return html.escape(s, quote=True)


def prepare_images():
    IMG_DIR.mkdir(exist_ok=True)
    out = {}
    for slug, *_ in SCREENS:
        im = Image.open(PNG_DIR / f"{slug}.png").convert("RGB")
        im = im.resize((400, round(400 * im.height / im.width)), Image.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=84, optimize=True)
        (IMG_DIR / f"{slug[:2]}.jpg").write_bytes(buf.getvalue())
        out[slug] = buf.getvalue()
    logo = Image.open(LOGO).convert("RGBA").resize((120, 120), Image.LANCZOS)
    buf = io.BytesIO()
    logo.save(buf, "PNG", optimize=True)
    (IMG_DIR / "logo.png").write_bytes(buf.getvalue())
    out["logo"] = buf.getvalue()
    return out


def counts():
    c = {"M": 0, "S": 0, "C": 0}
    for _, _, _, _, _, reqs, _ in SCREENS:
        for _, p in reqs:
            c[p] += 1
    return c


def pill(p):
    label, bg, fg = PRI_STYLE[p]
    return (f'<span style="{FONT}display:inline-block;background:{bg};color:{fg};font-size:11px;font-weight:700;'
            f'padding:2px 8px;border-radius:10px;white-space:nowrap">{label}</span>')


def build_html(src):
    """src(slug) -> image url (cid: or relative path)."""
    c = counts()
    total = sum(c.values())
    mvp = [s for s in SCREENS if s[3].startswith("MVP")]
    p2 = [s for s in SCREENS if s[3] == "Phase 2"]

    def h2(t):
        return (f'<tr><td style="padding:28px 28px 8px;{FONT}font-size:18px;font-weight:700;color:{DARK};'
                f'border-top:1px solid #E3E5E6">{t}</td></tr>')

    def para(t, pad="0 28px 10px"):
        return f'<tr><td style="padding:{pad};{FONT}font-size:14px;line-height:21px;color:#333639">{t}</td></tr>'

    rows = []
    rows.append(
        f'<tr><td style="background:{DARK};padding:22px 28px"><table role="presentation" width="100%"><tr>'
        f'<td width="64" valign="middle"><img src="{src("logo")}" width="56" height="56" alt="Nostos Radio 100.6" style="display:block;border:0"></td>'
        f'<td valign="middle" style="{FONT}color:#FFFFFF;padding-left:14px"><div style="font-size:12px;letter-spacing:2px;color:#FF4247;font-weight:700">REQUIREMENTS PRE-READ</div>'
        f'<div style="font-size:21px;font-weight:700;line-height:27px">Nostos Radio 100.6 mobile app</div></td></tr></table></td></tr>')
    rows.append(para("Hi all,", "24px 28px 8px"))
    rows.append(para(
        "Ahead of our requirements meeting on <b>[date / time]</b>, this email walks through the proposed mobile app "
        f"screen by screen. It covers <b>{len(SCREENS)} screens</b> and <b>{total} requirements</b>, each with an ID, a proposed "
        "priority, and the decisions we need to make. Please read it beforehand, and note comments against the IDs "
        "(for example <i>LIVE-06</i>) so we can use the meeting time to decide rather than present."))
    rows.append(para(
        "<b>About the screenshots.</b> They are design mock-ups, not a working app. The look follows nostosradio.gr "
        "(logo, red and charcoal palette, Rubik Mono One / Roboto fonts). Show names, hosts, tracks and times are placeholders."))

    rows.append(h2("How to read the priorities"))
    rows.append(para(f'{pill("M")} must be in the first release &nbsp; {pill("S")} should be, if time allows &nbsp; {pill("C")} nice to have. '
                     "These are my proposals for discussion, not agreed scope."))

    rows.append(h2("Meeting objectives"))
    rows.append(para("1. Confirm the scope of the first release (MVP) and what moves to Phase 2.<br>"
                     "2. Agree or assign the open decisions listed at the end.<br>"
                     "3. Identify content, rights and integration owners.<br>"
                     "4. Agree next steps for design, build and content preparation."))

    rows.append(h2("Suggested agenda"))
    ag = "".join(f'<tr><td width="70" style="padding:3px 0;{FONT}font-size:14px;color:#6B7174">{t}</td>'
                 f'<td style="padding:3px 0;{FONT}font-size:14px;color:#333639">{esc(x)}</td></tr>' for t, x in AGENDA)
    rows.append(f'<tr><td style="padding:0 28px 10px"><table role="presentation">{ag}</table></td></tr>')

    rows.append(h2("Proposed release plan at a glance"))
    rows.append(para(
        f"<b>MVP ({len(mvp)} screens):</b> "
        + ", ".join(f"{s[2]}" for s in mvp)
        + f".<br><b>Phase 2 ({len(p2)} screens):</b> " + ", ".join(s[2] for s in p2)
        + f".<br>Requirement count: {pill('M')} {c['M']} &nbsp; {pill('S')} {c['S']} &nbsp; {pill('C')} {c['C']}"))

    rows.append(h2("Screen-by-screen requirements"))
    for i, (slug, pre, title, phase, purpose, reqs, decs) in enumerate(SCREENS, 1):
        rq = "".join(
            f'<tr><td valign="top" style="padding:5px 8px 5px 0;{FONT}font-size:12px;color:#6B7174;white-space:nowrap">{pre}-{n:02d}</td>'
            f'<td valign="top" style="padding:5px 8px 5px 0;{FONT}font-size:13px;line-height:19px;color:#1F2124">{esc(t)}</td>'
            f'<td valign="top" style="padding:5px 0;text-align:right">{pill(p)}</td></tr>'
            for n, (t, p) in enumerate(reqs, 1))
        dc = ""
        if decs:
            items = "".join(f'<li style="margin:0 0 4px">{esc(d)}</li>' for d in decs)
            dc = (f'<div style="margin-top:10px;padding:10px 12px;background:#FDECEC;border-left:3px solid {RED};'
                  f'{FONT}font-size:12.5px;line-height:18px;color:#1F2124"><b>Decision needed</b>'
                  f'<ul style="margin:4px 0 0 16px;padding:0">{items}</ul></div>')
        rows.append(
            f'<tr><td style="padding:22px 28px 6px;border-top:1px solid #E3E5E6"><table role="presentation" width="100%"><tr>'
            f'<td width="210" valign="top"><img src="{src(slug)}" width="200" alt="Screen {i:02d}: {esc(title)}" '
            f'style="display:block;border:1px solid #D5D9DB;border-radius:14px"></td>'
            f'<td valign="top" style="padding-left:16px">'
            f'<div style="{FONT}font-size:12px;color:{RED};font-weight:700;letter-spacing:1px">SCREEN {i:02d} &middot; {esc(phase.upper())}</div>'
            f'<div style="{FONT}font-size:17px;font-weight:700;color:{DARK};margin:2px 0 2px">{esc(title)}</div>'
            f'<div style="{FONT}font-size:13px;color:#555B5E;margin-bottom:8px">{esc(purpose)}</div>'
            f'<table role="presentation" width="100%">{rq}</table>{dc}</td></tr></table></td></tr>')

    rows.append(h2("Cross-cutting requirements"))
    cc = "".join(
        f'<tr><td valign="top" width="140" style="padding:6px 8px 6px 0;{FONT}font-size:13px;font-weight:700;color:{DARK}">{esc(k)}</td>'
        f'<td valign="top" style="padding:6px 0;{FONT}font-size:13px;line-height:19px;color:#333639">{esc(v)}</td></tr>'
        for k, v in CROSS_CUTTING)
    rows.append(f'<tr><td style="padding:0 28px 10px"><table role="presentation" width="100%">{cc}</table></td></tr>')

    rows.append(h2("Decisions to make in the meeting"))
    dl = "".join(f'<tr><td valign="top" width="28" style="padding:4px 0;{FONT}font-size:13px;font-weight:700;color:{RED}">{n}.</td>'
                 f'<td style="padding:4px 0;{FONT}font-size:14px;line-height:20px;color:#333639">{esc(d)}</td></tr>'
                 for n, d in enumerate(DECISIONS, 1))
    rows.append(f'<tr><td style="padding:0 28px 10px"><table role="presentation" width="100%">{dl}</table></td></tr>')

    rows.append(h2("Before the meeting"))
    rows.append(para("Please send me any comments by <b>[date]</b>, ideally against the requirement IDs. "
                     "If you own content, rights, the website or the streaming platform, please bring what you can about the "
                     "decisions above, even if only a rough view.", "0 28px 8px"))
    rows.append(para("Thanks,<br><b>[Your name]</b><br>[Role / contact]", "10px 28px 28px"))

    return (
        '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        f'<title>{esc(SUBJECT)}</title></head>'
        '<body style="margin:0;padding:0;background:#F1F2F3">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1F2F3"><tr><td align="center" style="padding:20px 8px">'
        '<table role="presentation" width="680" cellpadding="0" cellspacing="0" style="width:680px;max-width:100%;background:#FFFFFF;border-radius:10px">'
        + "".join(rows) + '</table></td></tr></table></body></html>')


def build_text():
    c = counts()
    L = ["Hi all,", "",
         f"Ahead of our requirements meeting on [date / time], this email walks through the proposed Nostos Radio 100.6 mobile app, "
         f"screen by screen: {len(SCREENS)} screens and {sum(c.values())} requirements, each with an ID, a proposed priority and the decisions needed. "
         "Please note comments against the IDs (for example LIVE-06).", "",
         "Screenshots are design mock-ups with placeholder content (see the HTML version of this email for the images).",
         "Priority: Must = needed in first release, Should = if time allows, Could = nice to have (proposals for discussion).", "",
         "SUGGESTED AGENDA"]
    L += [f"  {t:>7}  {x}" for t, x in AGENDA]
    L += ["", "SCREEN-BY-SCREEN REQUIREMENTS", ""]
    for i, (slug, pre, title, phase, purpose, reqs, decs) in enumerate(SCREENS, 1):
        L.append(f"Screen {i:02d} - {title} [{phase}]")
        L.append(f"  {purpose}")
        for n, (t, p) in enumerate(reqs, 1):
            L.append(f"  {pre}-{n:02d} [{PRI_STYLE[p][0]}] {t}")
        for d in decs:
            L.append(f"  DECISION: {d}")
        L.append("")
    L.append("CROSS-CUTTING REQUIREMENTS")
    L += [f"  {k}: {v}" for k, v in CROSS_CUTTING]
    L += ["", "DECISIONS TO MAKE IN THE MEETING"]
    L += [f"  {n}. {d}" for n, d in enumerate(DECISIONS, 1)]
    L += ["", "Please send comments by [date].", "", "Thanks,", "[Your name]", "[Role / contact]"]
    return "\n".join(L)


def main():
    imgs = prepare_images()
    (HERE / "email-preview.html").write_text(build_html(lambda k: "images/logo.png" if k == "logo" else f"images/{k[:2]}.jpg"),
                                             encoding="utf-8")
    text = build_text()
    (HERE / "email.txt").write_text(text, encoding="utf-8")

    cids = {k: f"img-{k[:2] if k != 'logo' else 'logo'}@nostosradio.app" for k in imgs}
    html_body = build_html(lambda k: f"cid:{cids[k]}")

    msg = EmailMessage()
    msg["Subject"] = SUBJECT
    msg["X-Unsent"] = "1"            # Outlook opens the file as an unsent draft
    msg.set_content(text)
    msg.add_alternative(html_body, subtype="html")
    body = msg.get_body(("html",))
    for k, data in imgs.items():
        if k == "logo":
            body.add_related(data, "image", "png", cid=f"<{cids[k]}>", filename="logo.png")
        else:
            body.add_related(data, "image", "jpeg", cid=f"<{cids[k]}>", filename=f"{k[:2]}.jpg")
    (HERE / "Nostos-Radio-Requirements-Email.eml").write_bytes(bytes(msg))

    c = counts()
    print("screens:", len(SCREENS), "requirements:", sum(c.values()), c)
    for f in sorted(HERE.glob("*")):
        if f.is_file():
            print(f"{f.name}: {f.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
