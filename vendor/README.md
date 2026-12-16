# AROW-contract package

Mobile installs `arow-contract-0.4.0.tgz` through its npm lockfile. The archive
was built with `npm pack` from contract revision `e8572ac27ef8d57d7f023d23078fe77b7aed8c87a46f2dd582e64e5ee74ad662`.

| Check           | SHA-256                                                            |
| --------------- | ------------------------------------------------------------------ |
| Source tree     | `a97693629fc28426ceddbc75b6fb0641691b1e8843d38551e4e250459888fd48` |
| Package archive | `c980c14af26f50cdd8883a33b8d611466829f294d570c926ddb527df33f535bc` |

The source digest hashes sorted Git-tracked paths in that revision. For each
file it hashes the path, a null byte, the file’s lowercase SHA-256 in hexadecimal,
and a newline.

To update the package, version and test AROW-contract. Run `npm pack` from its
committed release revision. Replace the archive and npm pin together, and
record the source revision and digests for the build. Run Mobile’s railway
asset checks and the EAS archive test before shipping.
