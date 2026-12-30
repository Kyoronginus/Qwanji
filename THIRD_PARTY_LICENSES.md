# Third-Party Licenses

Qwanji bundles or derives data from the following third-party datasets, fonts, and libraries.

## Datasets

### KANJIDIC2
- **Copyright / Author:** Electronic Dictionary Research and Development Group (EDRDG) / James William Breen
- **License:** CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)
- **Usage & Derivative Notice:** 常用漢字メタデータ（`public/data/kanji-meta.json` の読み・画数・学年・頻度）を抽出・JSON 化して収録。派生データ部分も CC BY-SA 4.0 の条件で提供されます。

### KanjiVG
- **Copyright / Author:** Copyright (C) Ulrich Apel
- **License:** CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/)
- **Usage & Derivative Notice:** SVG 筆跡パスを座標サンプリングして `public/data/strokes/joyo.json` に変換して収録。派生データも CC BY-SA 3.0 の条件で提供されます。

### Tatoeba
- **Copyright / Author:** Tatoeba.org contributors
- **License:** CC BY 2.0 FR (https://creativecommons.org/licenses/by/2.0/fr/)
- **Usage & Modification Notice:** `jpn_sentences.tsv` から一部例文を抽出し、穴埋め形式へ加工して収録しています。

### graded-vocab-ja
- **Copyright / Author:** Copyright (c) marmooo
- **License:** CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)
- **Usage:** 熟語選定時の語彙頻度データとして利用しています。

### yomi-dict
- **Copyright / Author:** Copyright (c) marmooo
- **License:** Apache-2.0 (https://www.apache.org/licenses/LICENSE-2.0)
- **Usage:** 熟語の読み照合データとして利用しています。

### kanji-data
- **Copyright / Author:** mimneko
- **License:** CC0-1.0 (https://creativecommons.org/publicdomain/zero/1.0/)
- **Usage:** 10 段階難易度分類データの参照元として利用しています。

---

## Bundled Fonts

All bundled fonts are licensed under the **SIL Open Font License, Version 1.1** (https://scripts.sil.org/OFL):

- **Noto Sans JP** — Copyright 2014-2021 Adobe (with Reserved Font Name 'Source')
- **Zen Maru Gothic** — Copyright 2021 The Zen Maru Gothic Project Authors
- **Klee One** — Copyright 2020 The Klee Project Authors
- **Shippori Mincho** — Copyright 2021 The Shippori Mincho Project Authors
- **IBM Plex Mono** — Copyright (c) 2017 IBM Corp. with Reserved Font Name "Plex"

---

## Libraries & SDK

- **React / React DOM** — Copyright (c) Meta Platforms, Inc. and affiliates. — MIT (https://opensource.org/licenses/MIT)
- **sql.js** — Copyright (c) 2017 sql.js authors — MIT (https://opensource.org/licenses/MIT)
- **ts-fsrs** — Copyright (c) 2026 Open Spaced Repetition — MIT (https://opensource.org/licenses/MIT)
- **Capacitor (`@capacitor/core`, `@capacitor/android`)** — Copyright (c) 2017-present Drifty Co. — MIT (https://opensource.org/licenses/MIT)
- **Google ML Kit Digital Ink Recognition** — Copyright Google LLC — Google APIs / ML Kit Terms (https://developers.google.com/ml-kit/terms) — Android 版のオンデバイス手書き文字認識に利用しています。

---

## Full License Texts

### SIL Open Font License Version 1.1

```text
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

### MIT License

```text
MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
