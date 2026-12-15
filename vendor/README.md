# AROW-contract package

Mobile installs `arow-contract-0.3.0.tgz` through its npm lockfile. The archive was
built with `npm pack` in AROW-contract at base revision `c6bb0b4bfc26c604c8561fee00eec6eeaf7a33bebad3aaef996f800a58651cef0dc41d1938202b1f701b7110`
with the accompanying contract changes in the source checkout.

| Check           | SHA-256                                                            |
| --------------- | ------------------------------------------------------------------ |
| Source tree     | `a0c7ded1c8534e332eccade5ef5f57c6f7dccac7cfce22cc5ca17a0388d64f18` |
| Package archive | `886f72b2e0cb124f33dd39d812949e9d9f0d8f69c0e55b0d556ddc44aedd3756` |

The source digest hashes sorted Git-tracked and non-ignored source paths.
For each file it hashes the path, a null byte, the file's lowercase SHA-256
in hexadecimal, and a newline.

To update the package, version and test AROW-contract, run `npm pack` there,
and replace the archive and npm pin together. Update the source revision and
digests from that build. Run Mobile's rail asset checks and the EAS archive
test before shipping.
