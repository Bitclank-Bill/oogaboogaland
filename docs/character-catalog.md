# Independent character catalogs

Independent publication has retired. Changes to the [built-in cast](character-bundles.md)
ship with the island. Ooga Chat gets its built-in portraits through its own release.
Players can still [publish their own designs](character-repos.md) independently.

The catalog reader remains disabled on staging and production. The island uses
its bundled cast and answers requests for `/api/characters/catalog` with 404.
The ordinary deployment workflows leave stored catalog versions and portraits
untouched. [Equipment retention](character-equipment.md) runs separately on
both deployments of the island.

The [original design and staging trial](https://github.com/OogaBoogaX/oogaboogaland/blob/6800a384b851c698b21cf4916cf43bd88a346195/docs/character-catalog.md)
remain in the project history.
