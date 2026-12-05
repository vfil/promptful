# Validate prompt text with a TypeScript port of Jinja2's lexer and parser

The Python API rejects prompt text that `jinja2.Environment().parse()` rejects. Parity requires
Node to accept and reject exactly the same set of templates. No JavaScript library does: in a
97-case differential test, nunjucks disagreed with Jinja2 on 22 cases and @huggingface/jinja on
21, in both directions. So we port Jinja2 3.1.6's `lexer.py` and `parser.py` (about 1.9k lines,
parsing only, no rendering) to TypeScript. A differential fuzz test in CI, using pinned CPython
`jinja2==3.1.6` as the reference, fails on any disagreement.

## Considered Options

- **Pyodide (the real Jinja2, compiled to WebAssembly)**: byte-identical results, but it adds about
  1.5 s to startup and about 200 MB of memory, and puts a Python runtime inside the Node service.
- **nunjucks / @huggingface/jinja**: disagree with Jinja2 on about 22% of a small targeted test set.
- **A Python sidecar**: exact, but the service would still depend on Python.
