# Independent character catalogs

Changes to the [built-in cast](character-bundles.md) now ship with the island.
The separate catalog publisher has been retired. Ooga Chat gets its built-in
portraits through its own release.
Players can still [publish their own designs](character-repos.md) independently.

The catalog reader remains disabled on staging and production. The island uses
its bundled cast and answers requests for `/api/characters/catalog` with 404.
Island deployments leave stored catalog versions and portraits untouched.
Both environments still [check equipment retention](character-equipment.md).

The [original design and staging trial](https://github.com/OogaBoogaX/oogaboogaland/blob/6800a384b851c698b21cf4916cf43bd88a346195/docs/character-catalog.md)
remain in the project history.
