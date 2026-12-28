# MPage templates

`<id>/` holds `manifest.json` (`7d24h-template/v1`, `docFormat: "mpage"`),
`template.mpage` and `LICENSE`. "Add to my templates" in the app imports
`template.mpage` as a document of the user's own. It carries its chapters and its writing
plan; `chapters:<n>` and `writing-plan` in the tags say so before a download.

The files are built, never edited here: the text is in
`scripts/system-templates/mpage` of the 7d24h repository, and

```sh
node scripts/system-templates/build.mjs <this repository> <YYYY.M.N>
```

writes them. A new text needs a new version.

MPage 系统模板是一本打包好的书，自带章节和写作计划，由 7d24h 仓库的 `scripts/system-templates/mpage` 生成，
不在这里直接改。改了内容要换新的版本号。
