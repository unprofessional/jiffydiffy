//! BDD-style scenarios for the diff engine (`cargo test` in src-tauri/).
//! Scenario names read as "given/when → then".

use super::engine::{build_hunks, split_lines};
use super::*;

fn opts(algorithm: Algorithm, context_lines: usize) -> DiffOptions {
    DiffOptions { algorithm, ignore_case: false, ignore_whitespace: false, context_lines }
}
fn default_opts() -> DiffOptions { opts(Algorithm::Patience, 2) }

fn texts(h: &Hunk, op: fn(&LineOp) -> bool) -> Vec<String> {
    h.lines.iter().filter(|l| op(&l.op)).map(|l| l.text.clone()).collect()
}
fn is_ins(o: &LineOp) -> bool { matches!(o, LineOp::Insert) }
fn is_del(o: &LineOp) -> bool { matches!(o, LineOp::Delete) }

/// Apply hunks to A and return B, asserting every hunk is internally
/// consistent (headers match line counts, equal/delete lines match A).
fn apply(a: &str, hunks: &[Hunk]) -> Vec<String> {
    let a_lines = split_lines(a);
    let mut out = Vec::new();
    let mut ai = 0usize;
    let mut bi = 0usize;
    for h in hunks {
        let start = h.a_start - 1;
        assert!(start >= ai, "hunks must be ordered and non-overlapping");
        while ai < start { out.push(a_lines[ai].to_string()); ai += 1; bi += 1; }
        assert_eq!(h.b_start - 1, bi, "b_start must agree with the reconstructed position");
        let (mut ac, mut bc) = (0, 0);
        for l in &h.lines {
            match l.op {
                LineOp::Equal => {
                    assert_eq!(a_lines[ai], l.text, "equal line must match A");
                    out.push(l.text.clone()); ai += 1; bi += 1; ac += 1; bc += 1;
                }
                LineOp::Delete => {
                    assert_eq!(a_lines[ai], l.text, "deleted line must match A");
                    ai += 1; ac += 1;
                }
                LineOp::Insert => { out.push(l.text.clone()); bi += 1; bc += 1; }
            }
        }
        assert_eq!((ac, bc), (h.a_lines, h.b_lines), "hunk header counts must match its lines");
    }
    while ai < a_lines.len() { out.push(a_lines[ai].to_string()); ai += 1; }
    out
}

/// Tiny deterministic PRNG (xorshift) so the oracle needs no extra crates.
struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 { self.0 ^= self.0 << 13; self.0 ^= self.0 >> 7; self.0 ^= self.0 << 17; self.0 }
    fn below(&mut self, n: u64) -> u64 { self.next() % n }
}

fn random_doc(rng: &mut Rng, len: usize) -> Vec<String> {
    // Small alphabet → many repeated lines, which stresses alignment.
    (0..len).map(|_| format!("line {}", rng.below(6))).collect()
}

fn mutate(rng: &mut Rng, doc: &[String]) -> Vec<String> {
    let mut out = doc.to_vec();
    for _ in 0..rng.below(6) {
        let pos = if out.is_empty() { 0 } else { rng.below(out.len() as u64 + 1) as usize };
        match rng.below(3) {
            0 => out.insert(pos, format!("new {}", rng.below(4))),
            1 if pos < out.len() => { out.remove(pos); }
            _ if pos < out.len() => out[pos] = format!("changed {}", rng.below(4)),
            _ => {}
        }
    }
    out
}

#[test]
fn any_pair_applying_hunks_to_a_reconstructs_b() {
    let mut rng = Rng(0x9E37_79B9_7F4A_7C15);
    for case in 0..400 {
        let len = rng.below(15) as usize;
        let a_doc = random_doc(&mut rng, len);
        let b_doc = mutate(&mut rng, &a_doc);
        let trailing = if case % 2 == 0 { "\n" } else { "" };
        let a = a_doc.join("\n") + if a_doc.is_empty() { "" } else { trailing };
        let b = b_doc.join("\n") + if b_doc.is_empty() { "" } else { trailing };
        for algorithm in [Algorithm::Patience, Algorithm::Myers] {
            for ctx in [0, 1, 3] {
                let hunks = build_hunks(&a, &b, &opts(algorithm, ctx));
                assert_eq!(apply(&a, &hunks), b_doc, "case {case} {algorithm:?} ctx={ctx}\nA={a:?}\nB={b:?}");
            }
        }
    }
}

#[test]
fn identical_inputs_produce_no_hunks() {
    assert!(build_hunks("a\nb\n", "a\nb\n", &default_opts()).is_empty());
    assert!(build_hunks("", "", &default_opts()).is_empty());
}

#[test]
fn empty_left_side_is_a_pure_insert() {
    let h = build_hunks("", "x\ny\n", &default_opts());
    assert_eq!(h.len(), 1);
    assert_eq!((h[0].a_start, h[0].a_lines, h[0].b_start, h[0].b_lines), (1, 0, 1, 2));
    assert_eq!(texts(&h[0], is_ins), ["x", "y"]);
}

#[test]
fn empty_right_side_is_a_pure_delete() {
    let h = build_hunks("x\ny\n", "", &default_opts());
    assert_eq!(h.len(), 1);
    assert_eq!((h[0].a_start, h[0].a_lines, h[0].b_start, h[0].b_lines), (1, 2, 1, 0));
    assert_eq!(texts(&h[0], is_del), ["x", "y"]);
}

#[test]
fn mid_file_insert_without_context_reports_its_true_a_position() {
    // Previously a_start fell back to 1 for insert-first hunks.
    let h = build_hunks("a\nb\nc\nd\n", "a\nb\nNEW\nc\nd\n", &opts(Algorithm::Patience, 0));
    assert_eq!(h.len(), 1);
    assert_eq!((h[0].a_start, h[0].a_lines), (3, 0), "inserted before A line 3");
    assert_eq!((h[0].b_start, h[0].b_lines), (3, 1));
}

#[test]
fn mid_file_delete_without_context_reports_its_true_b_position() {
    let h = build_hunks("a\nb\nGONE\nc\n", "a\nb\nc\n", &opts(Algorithm::Patience, 0));
    assert_eq!((h[0].a_start, h[0].a_lines), (3, 1));
    assert_eq!((h[0].b_start, h[0].b_lines), (3, 0), "deleted before B line 3");
}

#[test]
fn replace_emits_deletes_before_inserts() {
    let h = build_hunks("x\ny\nw\n", "x\nz\nw\n", &default_opts());
    let ops: Vec<_> = h[0].lines.iter().map(|l| format!("{:?}", l.op)).collect();
    assert_eq!(ops, ["Equal", "Delete", "Insert", "Equal"]);
}

#[test]
fn crlf_input_leaves_no_carriage_returns_in_line_text() {
    let h = build_hunks("x\r\ny\r\n", "x\r\nz\r\n", &default_opts());
    for l in h.iter().flat_map(|h| &h.lines) {
        assert!(!l.text.contains('\r'), "line text {:?} carries a \\r", l.text);
    }
}

#[test]
fn crlf_versus_lf_with_same_content_is_not_a_change() {
    assert!(build_hunks("a\r\nb\r\n", "a\nb\n", &default_opts()).is_empty());
}

#[test]
fn ignore_whitespace_keeps_line_structure() {
    // Previously normalize() collapsed '\n' too, making the file one line.
    let o = DiffOptions { ignore_whitespace: true, ..default_opts() };
    let h = build_hunks("a\nb\nc\nd\ne\n", "a\nb\nC\nd\ne\n", &o);
    assert_eq!(h.len(), 1);
    assert_eq!(texts(&h[0], is_del), ["c"]);
    assert_eq!(texts(&h[0], is_ins), ["C"]);
    assert_eq!(h[0].a_lines, 5, "two context lines either side, not one giant line");
}

#[test]
fn ignore_whitespace_hides_whitespace_only_changes() {
    let o = DiffOptions { ignore_whitespace: true, ..default_opts() };
    assert!(build_hunks("fn  main() {\n\tx;\n", "fn main() {\n    x;  \n", &o).is_empty());
}

#[test]
fn ignore_whitespace_still_renders_original_text() {
    let o = DiffOptions { ignore_whitespace: true, context_lines: 1, ..default_opts() };
    let h = build_hunks("  keep  me\nold\n", "keep me\nnew\n", &o);
    assert_eq!(h[0].lines[0].text, "  keep  me", "context shows original spacing");
    assert_eq!(h[0].lines[0].b_text.as_deref(), Some("keep me"), "and B keeps its own spacing");
}

#[test]
fn matched_lines_carry_after_text_only_when_it_differs() {
    let o = DiffOptions { ignore_case: true, context_lines: 2, ..default_opts() };
    let h = build_hunks("Same\nexact\nOld\n", "SAME\nexact\nNew\n", &o);
    let eq: Vec<_> = h[0].lines.iter().filter(|l| matches!(l.op, LineOp::Equal)).collect();
    assert_eq!(eq.len(), 2);
    assert_eq!((eq[0].text.as_str(), eq[0].b_text.as_deref()), ("Same", Some("SAME")));
    assert_eq!((eq[1].text.as_str(), eq[1].b_text.as_deref()), ("exact", None));
    assert!(h[0].lines.iter().filter(|l| !matches!(l.op, LineOp::Equal)).all(|l| l.b_text.is_none()));
}

#[test]
fn b_text_is_omitted_from_json_when_absent() {
    let o = DiffOptions { ignore_case: true, context_lines: 1, ..default_opts() };
    let h = build_hunks("A\nx\n", "a\ny\n", &o);
    let json = serde_json::to_string(&h).unwrap();
    assert_eq!(json.matches("b_text").count(), 1, "only the case-differing context line: {json}");
}

#[test]
fn ignore_case_hides_case_only_changes_including_unicode() {
    let o = DiffOptions { ignore_case: true, ..default_opts() };
    assert!(build_hunks("Hello\nÄPFEL\n", "hello\näpfel\n", &o).is_empty());
}

#[test]
fn ignore_case_renders_original_casing() {
    let o = DiffOptions { ignore_case: true, ..default_opts() };
    let h = build_hunks("Same\nOld Line\n", "SAME\nNew Line\n", &o);
    assert_eq!(texts(&h[0], is_del), ["Old Line"]);
    assert_eq!(texts(&h[0], is_ins), ["New Line"]);
}

#[test]
fn changes_within_twice_the_context_merge_into_one_hunk() {
    let a = "1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n";
    // changes at lines 2 and 6: gap of 3 equal lines ≤ 2*ctx(2) → one hunk
    let b = "1\nX\n3\n4\n5\nY\n7\n8\n9\n10\n";
    assert_eq!(build_hunks(a, b, &opts(Algorithm::Patience, 2)).len(), 1);
    // changes at lines 2 and 9: gap of 6 > 4 → two hunks
    let b = "1\nX\n3\n4\n5\n6\n7\n8\nY\n10\n";
    assert_eq!(build_hunks(a, b, &opts(Algorithm::Patience, 2)).len(), 2);
}

#[test]
fn unicode_lines_survive_intact() {
    let h = build_hunks("👋 hi\ncafé\n", "👋 hi\ncafe\u{301}\nשלום\n", &default_opts());
    assert_eq!(texts(&h[0], is_ins), ["cafe\u{301}", "שלום"]);
}

#[test]
fn split_lines_handles_terminators() {
    assert_eq!(split_lines(""), Vec::<&str>::new());
    assert_eq!(split_lines("\n"), [""]);
    assert_eq!(split_lines("a"), ["a"]);
    assert_eq!(split_lines("a\n"), ["a"]);
    assert_eq!(split_lines("a\r\nb"), ["a", "b"]);
    assert_eq!(split_lines("a\n\nb\n"), ["a", "", "b"]);
    // documented: a lone trailing CR is stripped; bare-CR endings unsupported
    assert_eq!(split_lines("a\r"), ["a"]);
}

fn temp_file(name: &str, contents: &[u8]) -> std::path::PathBuf {
    let dir = std::env::temp_dir().join(format!("jiffydiffy-test-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let p = dir.join(name);
    std::fs::write(&p, contents).unwrap();
    p
}

#[test]
fn path_diff_against_an_empty_file_is_all_inserted() {
    // Previously mmap of a 0-byte file failed with EINVAL.
    let empty = temp_file("empty.txt", b"");
    let full = temp_file("full.txt", b"a\nb\n");
    let r = diff_paths(&empty, &full, default_opts()).expect("empty file must be readable");
    assert_eq!(r.hunks.len(), 1);
    assert_eq!(texts(&r.hunks[0], is_ins), ["a", "b"]);
}

#[test]
fn path_diff_with_a_missing_file_reports_missing_not_an_error() {
    let full = temp_file("present.txt", b"a\n");
    let missing = full.with_file_name("does-not-exist.txt");
    let r = diff_paths(&missing, &full, default_opts()).unwrap();
    assert!(matches!(r.a.kind, FileKind::Missing));
    assert!(r.hunks.is_empty());
}

#[test]
fn path_diff_with_a_binary_file_reports_binary() {
    let bin = temp_file("bin.dat", &[0u8, 159, 146, 150, 0, 1, 2]);
    let txt = temp_file("t.txt", b"a\n");
    let r = diff_paths(&bin, &txt, default_opts()).unwrap();
    assert!(matches!(r.a.kind, FileKind::Binary));
}
