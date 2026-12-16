# AROW-contract package

Mobile installs `arow-contract-0.3.1.tgz` through its npm lockfile. The archive
was built with `npm pack` from contract revision `28ed1d56bfa46b8d3acc334e7ac446ee15f00756b1dcc1a73947b6d18c6439ff`.

| Check           | SHA-256                                                            |
| --------------- | ------------------------------------------------------------------ |
| Source tree     | `54bcc383617c6d1756aacea95569cab394b1481a4a14b173a6eab53fc7cb53ed` |
| Package archive | `ca5627b1e68a71e2787c9c08b1594d9662aea0d51a8bc1becd7ec9762e6a322b` |

The source digest hashes sorted Git-tracked paths in that revision. For each
file it hashes the path, a null byte, the file’s lowercase SHA-256 in hexadecimal,
and a newline.

To update the package, version and test AROW-contract. Run `npm pack` from its
committed release revision. Replace the archive and npm pin together, and
record the source revision and digests for the build. Run Mobile’s railway
asset checks and the EAS archive test before shipping.
