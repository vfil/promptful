# The REST surface matches the Python API exactly, quirks included

`api-node` replaces a production service, and its clients (UI, SDK, CLI) must not be able to tell
the two apart. So the REST surface copies the Python API's observable behaviour exactly, including
behaviour that looks like a bug: pydantic-shaped 422 bodies, trailing-slash 307s, the silent
500-row cap on `GET /prompts`, a second Tombstone when deleting an already-deleted prompt, and
others listed under "Parity quirks" in SPEC.md. A black-box parity suite that runs against both
services is the gate for cutover. Fixing a quirk is a separate decision, made for both services at
once. The GraphQL surface is new and inherits none of these quirks.
