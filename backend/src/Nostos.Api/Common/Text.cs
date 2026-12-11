using System.Globalization;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;

namespace Nostos.Api.Common;

/// <summary>
/// Accent-insensitive, Greek/Latin search keys: "Νόστος" is indexed as "νοστος nostos",
/// so both "νοστος" and "nostos" find it.
/// </summary>
public static partial class SearchText
{
    private static readonly Dictionary<char, string> Greek = new()
    {
        ['α'] = "a", ['β'] = "v", ['γ'] = "g", ['δ'] = "d", ['ε'] = "e", ['ζ'] = "z", ['η'] = "i", ['θ'] = "th",
        ['ι'] = "i", ['κ'] = "k", ['λ'] = "l", ['μ'] = "m", ['ν'] = "n", ['ξ'] = "x", ['ο'] = "o", ['π'] = "p",
        ['ρ'] = "r", ['σ'] = "s", ['ς'] = "s", ['τ'] = "t", ['υ'] = "y", ['φ'] = "f", ['χ'] = "ch", ['ψ'] = "ps",
        ['ω'] = "o",
    };

    public static string Normalize(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return "";
        var decomposed = WebUtility.HtmlDecode(value).ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposed.Length);
        foreach (var c in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark) continue;
            sb.Append(c == 'ς' ? 'σ' : c);
        }
        return Whitespace().Replace(sb.ToString(), " ").Trim();
    }

    public static string Transliterate(string normalized)
    {
        var sb = new StringBuilder(normalized.Length);
        for (var i = 0; i < normalized.Length; i++)
        {
            var c = normalized[i];
            var next = i + 1 < normalized.Length ? normalized[i + 1] : '\0';
            if (next == 'υ' && c is 'ο' or 'α' or 'ε')
            {
                sb.Append(c switch { 'ο' => "ou", 'α' => "av", _ => "ev" });
                i++;
            }
            else if (Greek.TryGetValue(c, out var latin)) sb.Append(latin);
            else sb.Append(c);
        }
        return sb.ToString();
    }

    public static string Build(params string?[] parts)
    {
        var normalized = Normalize(string.Join(' ', parts.Where(p => !string.IsNullOrWhiteSpace(p))));
        var latin = Transliterate(normalized);
        return latin == normalized ? normalized : $"{normalized} {latin}";
    }

    /// <summary>Splits a user query into normalized terms, escaped for ILIKE.</summary>
    public static string[] Terms(string? query) =>
        Normalize(query)
            .Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Where(t => t.Length > 0)
            .Take(6)
            .Select(t => t.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_"))
            .ToArray();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();
}

public static partial class Slug
{
    public static string From(string? value, int maxLength = 120)
    {
        var latin = SearchText.Transliterate(SearchText.Normalize(Uri.UnescapeDataString(value ?? "")));
        var slug = NonAlphanumeric().Replace(latin, "-").Trim('-');
        if (slug.Length > maxLength) slug = slug[..maxLength].TrimEnd('-');
        return slug.Length == 0 ? "item" : slug;
    }

    [GeneratedRegex("[^a-z0-9]+")]
    private static partial Regex NonAlphanumeric();
}

public static partial class Html
{
    public static string? ToPlainText(string? html)
    {
        if (string.IsNullOrWhiteSpace(html)) return null;
        var text = WebUtility.HtmlDecode(Tags().Replace(html, " "));
        text = Spaces().Replace(text, " ").Trim();
        return text.Length == 0 ? null : text;
    }

    [GeneratedRegex("<[^>]+>")]
    private static partial Regex Tags();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();
}
