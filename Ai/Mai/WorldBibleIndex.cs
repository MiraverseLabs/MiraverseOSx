using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Text.RegularExpressions;

namespace MiraverseOSx.Ai.Mai
{
    public sealed record WorldBibleChunk(
        string SectionId,
        string ChapterTitle,
        string Subheading,
        string Text,
        string SourceRef,
        Dictionary<string, int> TermFrequencies,
        int WordCount
    );

    public sealed record WorldBibleHit(
        string SectionId,
        string ChapterTitle,
        string Subheading,
        string Excerpt,
        string SourceRef,
        double Score
    );

    public sealed record WorldBibleIndexStatus(
        bool Available,
        string SourcePath,
        int ChunkCount,
        int ChapterCount,
        string IndexedAtUtc
    );

    /// <summary>
    /// Parses and indexes the canonical docs/meridion-world-bible.html into searchable,
    /// section-attributed chunks with automatic mtime-based incremental refresh.
    /// </summary>
    public sealed class WorldBibleIndex
    {
        private static readonly HashSet<string> StopWords = new(StringComparer.OrdinalIgnoreCase)
        {
            "the","and","for","with","that","this","from","into","have","has","had","are","was","were","will","would",
            "about","what","when","where","which","who","whom","whose","why","how","can","could","should","tell","me",
            "you","your","our","their","they","them","there","here","been","being","also","than","then","only","some",
            "more","most","other","such","each","very","just","like","does","did","not","but","all","any","its","per"
        };

        private static readonly Regex SectionRegex = new(
            @"<section\s+id=""([^""]+)""[^>]*class=""chapter""[^>]*>(.*?)</section>",
            RegexOptions.Singleline | RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static readonly Regex H3Regex = new(
            @"<h3[^>]*>(.*?)</h3>",
            RegexOptions.Singleline | RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static readonly Regex SubBlockRegex = new(
            @"(?=<h4\b|<details\b|<div[^>]*class=""table-wrapper"")",
            RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static readonly Regex SubHeadingRegex = new(
            @"<(?:h4|summary|caption)[^>]*>(.*?)</(?:h4|summary|caption)>",
            RegexOptions.Singleline | RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static readonly Regex TableRowRegex = new(
            @"<tr[^>]*>(.*?)</tr>",
            RegexOptions.Singleline | RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static readonly Regex TableCellRegex = new(
            @"<t[hd][^>]*>(.*?)</t[hd]>",
            RegexOptions.Singleline | RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static readonly Regex HtmlTagRegex = new(
            @"<[^>]+>",
            RegexOptions.Singleline | RegexOptions.Compiled);

        private static readonly Regex TokenRegex = new(
            @"[a-z0-9'\-]+",
            RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private readonly string _htmlPath;
        private readonly object _sync = new();
        private DateTime _lastWriteUtc = DateTime.MinValue;
        private DateTime _indexedAtUtc = DateTime.MinValue;
        private List<WorldBibleChunk> _chunks = new();
        private Dictionary<string, int> _docFreq = new(StringComparer.OrdinalIgnoreCase);
        private int _chapterCount;

        public WorldBibleIndex(string repoRoot)
        {
            _htmlPath = ResolveWorldBiblePath(repoRoot);
            EnsureFresh(force: false);
        }

        private static string ResolveWorldBiblePath(string repoRoot)
        {
            var candidates = new[]
            {
                Path.Combine(repoRoot, "docs", "meridion-world-bible.html"),
                Path.Combine(AppContext.BaseDirectory, "docs", "meridion-world-bible.html"),
                Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "docs", "meridion-world-bible.html"))
            };
            foreach (var path in candidates)
            {
                if (File.Exists(path)) return Path.GetFullPath(path);
            }
            return Path.GetFullPath(candidates[0]);
        }

        public WorldBibleIndexStatus GetStatus()
        {
            EnsureFresh(force: false);
            lock (_sync)
            {
                return new WorldBibleIndexStatus(
                    Available: File.Exists(_htmlPath) && _chunks.Count > 0,
                    SourcePath: _htmlPath,
                    ChunkCount: _chunks.Count,
                    ChapterCount: _chapterCount,
                    IndexedAtUtc: _indexedAtUtc == DateTime.MinValue ? "" : _indexedAtUtc.ToString("O")
                );
            }
        }

        public WorldBibleIndexStatus Reindex()
        {
            EnsureFresh(force: true);
            return GetStatus();
        }

        public void EnsureFresh(bool force)
        {
            if (!File.Exists(_htmlPath)) return;
            var writeTime = File.GetLastWriteTimeUtc(_htmlPath);
            lock (_sync)
            {
                if (!force && _chunks.Count > 0 && writeTime == _lastWriteUtc) return;

                var html = File.ReadAllText(_htmlPath);
                var chunks = new List<WorldBibleChunk>();
                var df = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
                var chapters = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

                foreach (Match sec in SectionRegex.Matches(html))
                {
                    string sectionId = sec.Groups[1].Value.Trim();
                    string body = sec.Groups[2].Value;
                    string chapterTitle = CleanHtml(H3Regex.Match(body).Groups[1].Value);
                    if (string.IsNullOrWhiteSpace(chapterTitle)) chapterTitle = sectionId;
                    chapters.Add(sectionId);

                    var parts = SubBlockRegex.Split(body);
                    foreach (var part in parts)
                    {
                        if (string.IsNullOrWhiteSpace(part)) continue;
                        string subheading = CleanHtml(SubHeadingRegex.Match(part).Groups[1].Value);
                        string plain = ExtractReadableText(part);
                        if (plain.Length < 25) continue;

                        // Keep chunks well-sized (~1400 chars max) so retrieval stays focused.
                        foreach (var slice in SliceText(plain, 1400))
                        {
                            var tf = CountTerms(chapterTitle + " " + subheading + " " + slice);
                            if (tf.Count == 0) continue;
                            foreach (var term in tf.Keys)
                            {
                                df[term] = df.TryGetValue(term, out var c) ? c + 1 : 1;
                            }
                            chunks.Add(new WorldBibleChunk(
                                SectionId: sectionId,
                                ChapterTitle: chapterTitle,
                                Subheading: string.IsNullOrWhiteSpace(subheading) ? chapterTitle : subheading,
                                Text: slice,
                                SourceRef: $"docs/meridion-world-bible.html#{sectionId}",
                                TermFrequencies: tf,
                                WordCount: tf.Values.Sum()
                            ));
                        }
                    }
                }

                _chunks = chunks;
                _docFreq = df;
                _chapterCount = chapters.Count;
                _lastWriteUtc = writeTime;
                _indexedAtUtc = DateTime.UtcNow;
            }
        }

        public List<WorldBibleHit> Search(string query, int maxResults = 4)
        {
            if (string.IsNullOrWhiteSpace(query)) return new List<WorldBibleHit>();
            EnsureFresh(force: false);

            var queryTerms = Tokenize(query).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            if (queryTerms.Count == 0) return new List<WorldBibleHit>();
            string normQuery = query.Trim().ToLowerInvariant();

            lock (_sync)
            {
                int n = Math.Max(1, _chunks.Count);
                double avgLen = _chunks.Count > 0 ? _chunks.Average(c => (double)c.WordCount) : 100.0;
                var scored = new List<(WorldBibleChunk Chunk, double Score)>();

                foreach (var chunk in _chunks)
                {
                    double score = 0;
                    foreach (var term in queryTerms)
                    {
                        if (chunk.TermFrequencies.TryGetValue(term, out int freq))
                        {
                            int df = _docFreq.TryGetValue(term, out int d) ? d : 1;
                            double idf = Math.Log(1.0 + (n - df + 0.5) / (df + 0.5));
                            const double k1 = 1.5;
                            const double b = 0.75;
                            double tfNorm = (freq * (k1 + 1.0)) / (freq + k1 * (1.0 - b + b * (chunk.WordCount / Math.Max(1.0, avgLen))));
                            score += idf * tfNorm;
                        }
                        if (chunk.ChapterTitle.Contains(term, StringComparison.OrdinalIgnoreCase)) score += 1.4;
                        if (chunk.Subheading.Contains(term, StringComparison.OrdinalIgnoreCase)) score += 1.2;
                    }

                    if (normQuery.Length >= 4 && chunk.Text.Contains(normQuery, StringComparison.OrdinalIgnoreCase))
                    {
                        score += 3.5;
                    }

                    if (score > 0.25)
                    {
                        scored.Add((chunk, score));
                    }
                }

                return scored
                    .OrderByDescending(x => x.Score)
                    .Take(Math.Clamp(maxResults, 1, 10))
                    .Select(x => new WorldBibleHit(
                        SectionId: x.Chunk.SectionId,
                        ChapterTitle: x.Chunk.ChapterTitle,
                        Subheading: x.Chunk.Subheading,
                        Excerpt: BuildExcerpt(x.Chunk.Text, queryTerms, 340),
                        SourceRef: x.Chunk.SourceRef,
                        Score: Math.Round(x.Score, 3)
                    ))
                    .ToList();
            }
        }

        private static string ExtractReadableText(string htmlFragment)
        {
            // Preserve table rows as "Col1: Col2 — Col3" lines for clean lore/lexicon lookup.
            string withRows = TableRowRegex.Replace(htmlFragment, m =>
            {
                var cells = TableCellRegex.Matches(m.Groups[1].Value)
                    .Select(c => CleanHtml(c.Groups[1].Value))
                    .Where(s => !string.IsNullOrWhiteSpace(s))
                    .ToList();
                return cells.Count > 0 ? "\n" + string.Join(" — ", cells) + ". " : " ";
            });
            return CleanHtml(withRows);
        }

        private static string CleanHtml(string raw)
        {
            if (string.IsNullOrEmpty(raw)) return string.Empty;
            string stripped = HtmlTagRegex.Replace(raw, " ");
            string decoded = WebUtility.HtmlDecode(stripped);
            return Regex.Replace(decoded, @"\s+", " ").Trim();
        }

        private static IEnumerable<string> SliceText(string text, int maxLen)
        {
            if (text.Length <= maxLen)
            {
                yield return text;
                yield break;
            }
            int pos = 0;
            while (pos < text.Length)
            {
                int len = Math.Min(maxLen, text.Length - pos);
                int cut = pos + len;
                if (cut < text.Length)
                {
                    int lastPeriod = text.LastIndexOf(". ", cut, Math.Min(300, len), StringComparison.Ordinal);
                    if (lastPeriod > pos + 200) cut = lastPeriod + 1;
                }
                yield return text[pos..cut].Trim();
                pos = cut;
                while (pos < text.Length && char.IsWhiteSpace(text[pos])) pos++;
            }
        }

        private static IEnumerable<string> Tokenize(string text)
        {
            foreach (Match m in TokenRegex.Matches(text))
            {
                string tok = m.Value.ToLowerInvariant().Trim('\'', '-');
                if (tok.Length >= 2 && !StopWords.Contains(tok))
                {
                    yield return tok;
                }
            }
        }

        private static Dictionary<string, int> CountTerms(string text)
        {
            var dict = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            foreach (var tok in Tokenize(text))
            {
                dict[tok] = dict.TryGetValue(tok, out var c) ? c + 1 : 1;
            }
            return dict;
        }

        private static string BuildExcerpt(string text, List<string> terms, int maxChars)
        {
            if (text.Length <= maxChars) return text;
            int bestIdx = -1;
            foreach (var term in terms)
            {
                int idx = text.IndexOf(term, StringComparison.OrdinalIgnoreCase);
                if (idx >= 0 && (bestIdx < 0 || idx < bestIdx)) bestIdx = idx;
            }
            int start = bestIdx > 60 ? bestIdx - 60 : 0;
            if (start > 0)
            {
                int space = text.IndexOf(' ', start);
                if (space > 0 && space < start + 25) start = space + 1;
            }
            int len = Math.Min(maxChars, text.Length - start);
            string snippet = text.Substring(start, len).Trim();
            if (start > 0) snippet = "…" + snippet;
            if (start + len < text.Length) snippet += "…";
            return snippet;
        }
    }
}
