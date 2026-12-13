use super::types::{Algorithm, DiffOptions, Hunk, Line, LineOp};
use similar::{capture_diff_slices_deadline, group_diff_ops, Algorithm as SimilarAlgo, DiffTag};
use std::borrow::Cow;
use std::time::{Duration, Instant};

/// Wall-clock budget for the line diff. When it expires `similar` stops
/// refining and returns a coarser (still correct) diff.
const DIFF_TIMEOUT: Duration = Duration::from_millis(1500);

/// Split text into lines without their terminators. Both `\n` and `\r\n` end a
/// line, so CRLF input never leaves a `\r` in the displayed text. A final
/// terminator does not start an extra empty line ("a\n" is one line), and the
/// empty string has no lines. A lone `\r` at the very end is also dropped
/// (`"a\r"` → `["a"]`); bare-CR (classic Mac) line endings are not supported.
pub(crate) fn split_lines(s: &str) -> Vec<&str> {
    s.split_inclusive('\n')
        .map(|l| {
            let l = l.strip_suffix('\n').unwrap_or(l);
            l.strip_suffix('\r').unwrap_or(l)
        })
        .collect()
}

/// The comparison key for one line under the given options. Only used to
/// decide equality — hunks always carry the original text.
pub(crate) fn line_key<'a>(line: &'a str, opts: &DiffOptions) -> Cow<'a, str> {
    let mut key: Cow<str> = Cow::Borrowed(line);
    if opts.ignore_whitespace {
        // Collapse runs of whitespace *within* the line and trim its ends.
        key = Cow::Owned(key.split_whitespace().collect::<Vec<_>>().join(" "));
    }
    if opts.ignore_case {
        key = Cow::Owned(key.to_lowercase());
    }
    key
}

fn algo(opts: &DiffOptions) -> SimilarAlgo {
    match opts.algorithm {
        Algorithm::Myers => SimilarAlgo::Myers,
        Algorithm::Patience => SimilarAlgo::Patience,
    }
}

pub(crate) fn build_hunks(a: &str, b: &str, opts: &DiffOptions) -> Vec<Hunk> {
    let a_lines = split_lines(a);
    let b_lines = split_lines(b);
    let a_keys: Vec<Cow<str>> = a_lines.iter().map(|l| line_key(l, opts)).collect();
    let b_keys: Vec<Cow<str>> = b_lines.iter().map(|l| line_key(l, opts)).collect();

    let deadline = Instant::now() + DIFF_TIMEOUT;
    let ops = capture_diff_slices_deadline(algo(opts), &a_keys, &b_keys, Some(deadline));

    let mut hunks = Vec::new();
    for group in group_diff_ops(ops, opts.context_lines) {
        let Some(first) = group.first() else { continue };
        // 1-based position where the hunk starts on each side. For a side with
        // no lines in this hunk (pure insert / pure delete) this is the line
        // the change sits before, which is what the UI scrolls to.
        let a_start = first.old_range().start + 1;
        let b_start = first.new_range().start + 1;
        let (mut a_count, mut b_count) = (0usize, 0usize);
        let mut lines = Vec::<Line>::new();

        for op in &group {
            let (tag, old, new) = op.as_tag_tuple();
            match tag {
                DiffTag::Equal => {
                    a_count += old.len();
                    b_count += new.len();
                    // Under ignore options the two sides can match without
                    // being identical; carry B's own text so each side shows
                    // what is actually in it.
                    lines.extend(old.zip(new).map(|(i, j)| Line {
                        op: LineOp::Equal,
                        text: a_lines[i].to_string(),
                        b_text: (a_lines[i] != b_lines[j]).then(|| b_lines[j].to_string()),
                    }));
                }
                DiffTag::Delete | DiffTag::Insert | DiffTag::Replace => {
                    a_count += old.len();
                    b_count += new.len();
                    lines.extend(old.map(|i| Line { op: LineOp::Delete, text: a_lines[i].to_string(), b_text: None }));
                    lines.extend(new.map(|i| Line { op: LineOp::Insert, text: b_lines[i].to_string(), b_text: None }));
                }
            }
        }

        hunks.push(Hunk { a_start, a_lines: a_count, b_start, b_lines: b_count, lines });
    }

    hunks
}
