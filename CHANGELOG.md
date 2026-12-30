# [0.14.0](https://github.com/synapsmedia/synapsmedia-search/compare/v0.13.0...v0.14.0) (2026-12-30)


### Features

* pages among the posts, in one list called "Posts & Pages" ([#28](https://github.com/synapsmedia/synapsmedia-search/issues/28)) ([b9c5f7a](https://github.com/synapsmedia/synapsmedia-search/commit/b9c5f7acf2595b1c2692259e71270a2e8835f226))

# [0.13.0](https://github.com/synapsmedia/synapsmedia-search/compare/v0.12.2...v0.13.0) (2026-12-30)


### Features

* leave common words out of a Pagefind search, from a list per language or your own (stopWords) ([#26](https://github.com/synapsmedia/synapsmedia-search/issues/26)) ([093f17b](https://github.com/synapsmedia/synapsmedia-search/commit/093f17bc35cc163d9fdf464286031d894d836a4e))

## [0.12.2](https://github.com/synapsmedia/synapsmedia-search/compare/v0.12.1...v0.12.2) (2026-12-28)


### Performance Improvements

* wait 250 ms before searching a Pagefind index, so half-typed words download nothing ([#22](https://github.com/synapsmedia/synapsmedia-search/issues/22)) ([564cbfe](https://github.com/synapsmedia/synapsmedia-search/commit/564cbfeebee595c3fc7bb4a3a40b5227a4779933))

## [0.12.1](https://github.com/synapsmedia/synapsmedia-search/compare/v0.12.0...v0.12.1) (2026-12-28)


### Bug Fixes

* read the JSON settings block also when it comes after the loader ([#21](https://github.com/synapsmedia/synapsmedia-search/issues/21)) ([e9957d3](https://github.com/synapsmedia/synapsmedia-search/commit/e9957d3648cd7ee5de3dcaae9aed69a82e8da854))

# [0.12.0](https://github.com/synapsmedia/synapsmedia-search/compare/v0.11.0...v0.12.0) (2026-12-27)


### Features

* choose which tags and authors of a Pagefind record are filters; export RECORD_FORMAT ([#19](https://github.com/synapsmedia/synapsmedia-search/issues/19)) ([4340de2](https://github.com/synapsmedia/synapsmedia-search/commit/4340de2c62e15a7eef09da2753f1569648b866c7))

# [0.11.0](https://github.com/synapsmedia/synapsmedia-search/compare/v0.10.0...v0.11.0) (2026-12-27)


### Features

* commands in the search field, with a message under it ([#18](https://github.com/synapsmedia/synapsmedia-search/issues/18)) ([91cef43](https://github.com/synapsmedia/synapsmedia-search/commit/91cef43e7f3bbfd226e5a1c541aea414b26b759c))

# [0.10.0](https://github.com/synapsmedia/synapsmedia-search/compare/v0.9.0...v0.10.0) (2026-12-27)


### Features

* a section for pages, dates of posts, and sections that don't show ([#17](https://github.com/synapsmedia/synapsmedia-search/issues/17)) ([a71be5f](https://github.com/synapsmedia/synapsmedia-search/commit/a71be5f88a304b209bd40d9f1eed8059b8768ce3))

# [0.9.0](https://github.com/synapsmedia/synapsmedia-search/compare/v0.8.0...v0.9.0) (2026-12-26)


### Features

* filters in the search field, and newest first ([#16](https://github.com/synapsmedia/synapsmedia-search/issues/16)) ([a653bde](https://github.com/synapsmedia/synapsmedia-search/commit/a653bde510d93f82683d70d95ffb2c2e3ba04984))

# [0.8.0](https://github.com/synapsmedia/synapsmedia-search/compare/v0.7.0...v0.8.0) (2026-12-25)


### Features

* layouts, and a site owner's design next to the theme's ([#15](https://github.com/synapsmedia/synapsmedia-search/issues/15)) ([88e9f96](https://github.com/synapsmedia/synapsmedia-search/commit/88e9f965b8edcdd3d63f22ff6c9a12e73d581246))

# [0.7.0](https://github.com/synapsmedia/synapsmedia-search/compare/v0.6.0...v0.7.0) (2026-12-24)


### Bug Fixes

* Pagefind works when Ghost Admin is on another domain than the site ([888b2b8](https://github.com/synapsmedia/synapsmedia-search/commit/888b2b8fb98a3165a11c1bee5c04328de072704d))


### Features

* Pagefind's index can be anywhere, and its address is required ([22fb81a](https://github.com/synapsmedia/synapsmedia-search/commit/22fb81a89914b16d768c60039560359a0378b4bc))

# [0.6.0](https://github.com/synapsmedia/synapsmedia-search/compare/v0.5.0...v0.6.0) (2026-12-24)


### Features

* remove the Synaps Media adapter and its loader ([#13](https://github.com/synapsmedia/synapsmedia-search/issues/13)) ([ed0f3dc](https://github.com/synapsmedia/synapsmedia-search/commit/ed0f3dce29a323a912c9454143d864f2aa77054e))

# [0.5.0](https://github.com/synapsmedia/synapsmedia-search/compare/v0.4.0...v0.5.0) (2026-12-24)


### Features

* adapters say which search engine answers (`name`) ([#12](https://github.com/synapsmedia/synapsmedia-search/issues/12)) ([a48af85](https://github.com/synapsmedia/synapsmedia-search/commit/a48af8596124e7877cdd01706fe80005a2110de0))

# [0.4.0](https://github.com/synapsmedia/synapsmedia-search/compare/v0.3.0...v0.4.0) (2026-12-24)


### Features

* Pagefind ranks title matches first, and finds posts by tag and author ([#10](https://github.com/synapsmedia/synapsmedia-search/issues/10)) ([2b77f8e](https://github.com/synapsmedia/synapsmedia-search/commit/2b77f8e27253d975e02c8aa823c85701fc4fbbb6))

# [0.3.0](https://github.com/synapsmedia/synapsmedia-search/compare/v0.2.1...v0.3.0) (2026-12-23)


### Features

* Pagefind adapter: full-text search from a static index ([#9](https://github.com/synapsmedia/synapsmedia-search/issues/9)) ([9ef8637](https://github.com/synapsmedia/synapsmedia-search/commit/9ef86371fdf6006aca23ea63f8f6ba9d15a3b184))

## [0.2.1](https://github.com/synapsmedia/synapsmedia-search/compare/v0.2.0...v0.2.1) (2026-12-09)


### Bug Fixes

* Turkish dotless ı matches i in the Ghost adapter and in highlights ([#5](https://github.com/synapsmedia/synapsmedia-search/issues/5)) ([f0e9998](https://github.com/synapsmedia/synapsmedia-search/commit/f0e999838713bbe2112f6b784f6310df612d4470))

# [0.2.0](https://github.com/synapsmedia/synapsmedia-search/compare/v0.1.1...v0.2.0) (2026-12-09)


### Features

* site label overrides under the dialog's own keys; dist/labels.json with every language's strings ([#4](https://github.com/synapsmedia/synapsmedia-search/issues/4)) ([61b09ed](https://github.com/synapsmedia/synapsmedia-search/commit/61b09ed582fd8322b0af65ed04f43af16b881ffc))

## [0.1.1](https://github.com/synapsmedia/synapsmedia-search/compare/v0.1.0...v0.1.1) (2026-12-09)


### Bug Fixes

* normalised repository URL; publish with npm trusted publishing ([#3](https://github.com/synapsmedia/synapsmedia-search/issues/3)) ([4a2a812](https://github.com/synapsmedia/synapsmedia-search/commit/4a2a8129dbd604298212c95e6ba1da97bb487e31))

# [0.1.0](https://github.com/synapsmedia/synapsmedia-search/compare/v0.0.0...v0.1.0) (2026-12-09)


### Features

* search dialog for Ghost sites, a drop-in for sodo-search ([7e68bd7](https://github.com/synapsmedia/synapsmedia-search/commit/7e68bd72c1659d10c207c8dd67bffbeb58ea40f5))
* Synaps Media search API on the site's own /.search/ path ([#1](https://github.com/synapsmedia/synapsmedia-search/issues/1)) ([63d3df2](https://github.com/synapsmedia/synapsmedia-search/commit/63d3df2f573abc782a2dd3f42d8ef185f493b790))
