# AROW-contract package

Mobile installs `arow-contract-0.2.0.tgz` through its npm lockfile. The archive was
built with `npm pack` in AROW-contract at base revision `aed1e59961a862161672e3cbe454f0fe2ae164020dc41d1938202b1f701b7110`
with the accompanying contract changes in the source checkout.

| Check           | SHA-256                                                            |
| --------------- | ------------------------------------------------------------------ |
| Source tree     | `839cf8fd81492722a9ee5ec3d999f2e915b2dc38aa7e2b0b9aad42d991772cbc` |
| Package archive | `9fb74efcd3cb62caa3e49de0e10888a4574bd7e4ef7ecb3ca0494b5813160078` |

The source digest hashes sorted Git-tracked and non-ignored source paths.
For each file it hashes the path, a null byte, the file's lowercase SHA-256
in hexadecimal, and a newline.

To update the package, version and test AROW-contract, run `npm pack` there,
and replace the archive and npm pin together. Update the source revision and
digests from that build. Run Mobile's rail asset checks and the EAS archive
test before shipping.
