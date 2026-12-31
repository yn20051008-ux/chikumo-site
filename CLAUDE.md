# chikumo.jp(タトて ─ タトバースの3D空間のサイト)

**このサイトは、タトてとタトバースを紹介する1頁の3D空間である。**
「タトて」と検索したら出てくること(検索・AIの答え)が目的。決めごとの正本は、タトてのリポジトリ(`tatoru-ios`)の
`Docs/思鳴の継.md`「chikumo.jp は、タトバースを紹介する3D空間のサイトに作り直す」と、線画 `chikumo-renewal`(案A)。

## 2026-12-10 の作り直しで、前の内容(畜物語)を下ろした

理由(オーナーの言葉のまま): **「既存の内容は廃止して、タトバースをメインに紹介する」**(2026-12-10)。

- 下ろす前の `main` には印 `before-renewal-2026-12-10` が付いている。前の頁・文書・道具はそこから取り出せる
- 下ろした URL は `404.html`(見つかりません・トップへの案内)になる。トップへ一括で転送しない
- `sw.js` は、前のサイトが入れた Service Worker を外すためだけにある(溜めを消して自分を外す)。**新しく Service Worker を登録しない**

## 置いてある物

| 物 | 何か | 触ってよいか |
|---|---|---|
| `index.html` / `site.js` | トップの頁(①入口 ②場所ごとの字 ③いちばん下の紙)。字とボタンは3Dの上に重ねる本物の字 | 頁の鳴 |
| `3d/` | 3D空間の道(`michi.js`)・止め絵と、ブレンダーで作った前の場面(`chikumo3d.js`・`tatoverse.glb`・`place-3.glb`・`place-4.glb`・`vendor/draco/`)。前の場面は、トップの頁からは読まない ── はかる頁 `hakari/heya/` だけが使う。作る式は `tatoru-ios` の `Scripts/site_blender/` | 3Dの鳴だけ。頁から触らない |
| `3d/shima/` | 入口と島の3D。アプリの島の台本から、`tatoru-ios` の `Scripts/site_shima/tsukuru.py` が作る(枠 `index.html`・島 `shima.js`・島とこっこの網 `ami.js`・描く式 `shiki.js`・控えの式 `hikae.js`)。`shiki.js` は、島の式を少ない本数にまとめて先に組み、初めの待ちを短くする。式をまとめて組む口(KHR_parallel_shader_compile)が無いブラウザ(Firefox など)と、まとめた式が組めない端末は、`hikae.js` を読んで元の式のまま描く。どちらも出せない時は止め絵のまま | 3Dの鳴だけ。手で直さず、道具で作り直す。`shiki.js` と `hikae.js` は必ず一緒に公開する |
| `3d/basho/` | 扉の先の本物の場所(部屋・タトベガス・タトモール・タトカフェ・タト空港)。アプリの場所の台本から、`tatoru-ios` の `Scripts/site_shima/tsukuru.py --basho` が作る(枠 `index.html`・本体 `hon.js`(部屋はこの中)・場所の本4つ)。こっこの網は `3d/shima/ami.js` を借りる。止め絵(`3d/poster-heya` など5場所)は、同じ所の `tomee.cjs` が本物の絵から撮る | 道具だけ。手で直さない |
| `umi/` | 新しい海を試す頁(アプリの島渡り)。`tatoru-ios` の `Scripts/site_shima/umi.py` が作る。検索に載せない・トップの頁からの道は無い | 手で直さない |
| `Library/tatote/` の `index.html`・`hondana.css`・`tana.js`・`sho.js`・`hon/`・`data/`(生きている本棚と、本の章) | `tatoru-ios` の `python3 Scripts/hondana.py --site <この場所>` が、目次(`Docs/本棚/目次.json`)と Git の履歴から作る。背表紙の厚さ＝本の本当の行数・日付のつまみ・行の生まれ。門(出してはいけない語・実物と1字でも違う・数字が現物と違う・印の無い解説・ひらけない本の中身)に当たると作らない | **手で直さない。** 直すのは `tatoru-ios` の `Scripts/hondana.py` と `Scripts/hondana/`。章を足し引きしたら `sitemap.xml` も直す |
| `Library/index.html`・`Library/tatote/tsukaikata/`・`Library/tatote/kimarigoto/`・`nijusshiki/` | 残す頁(手で書く)。`tatoru-ios` の `Docs/本棚/蔵書.json` と `Scripts/bookshelf.py` が元との食い違いを見張る | 中身(字・数・並び)を手で変えない(URLも変えない)。見た目だけ直すときは、前後で札の数と数字を機械で突き合わせる |
| `robots.txt` / `sitemap.xml` / `llms.txt` | 検索とAIへの案内。サイトマップは残る頁だけ | 頁を足し引きしたら直す |
| `app-ads.txt` / `CNAME` | 広告の届け出・独自ドメイン | **1バイトも変えない** |
| `404.html` | 見つかりません | |
| `go.html` / `ab/go.js` | 中継の頁 `chikumo.jp/go?from=instagram\|youtube`。来た元を1回数えて、すぐ App Store へ送る(Instagram・YouTube のリンクの先)。検索に載せない・サイトマップに入れない | 頁の鳴。URL を変えない(外のリンクが指している) |

## 字の決まり

- 字の中身は、`tatoru-ios` の思鳴の継・層の本・仕様表・残す頁(使い方・決まりごと)に書いてある事実だけで書く。**評価の点・人数などを作らない**
- 作り手の名前は **KAWAGOE**。個人名を書かない
- 字は端末の字(字の形のファイルを読ませない)。押す物は画面の下半分へ
- 線画に無い部分・ほかの言語・お知らせの登録・解析の道具を足さない
- 音はトップの「こっこちゃんのおさんぽ」のみ。初期は消音、音符ボタンで切り替え、場所に合わせて楽器を変える。
- ABテストで入れ替える所の印: 入口の1行 `data-ab="hero-line"`・App Store のボタン `data-count="appstore"`。印を消さない

## 比べ(ABテスト)

**進め方の正本は `tatoru-ios` の `Docs/サイトの比べ/進め方.md`。ここには写さない。**

- `ab/current.json` は今の比べ(0か1つ)。**手で書かない** ── `tatoru-ios` の `python3 Scripts/site_ab.py write-site <この場所>` が台帳から書く
- `ab/ab.js` は割り当てと数え(開いた・App Store を押した)。数えるのは https://chikumo.jp からだけ。`?ab=a` / `?ab=b` で指定して見たときは数えない

## 🚨 公開の流れ

**公開サイト(chikumo.jp)は `main` ブランチから自動で出る(GitHub Pages)。**
作業の枝へ push しただけ・PR を作っただけでは出ない。`main` に入って初めて出る。

1. 作業の枝で直す → 確かめる(iPhone シミュレータの Safari で下へ送る・`?poster` でも読める)
2. commit・push → `main` への PR を作る
3. **PR の URL を伝えて止める。マージはオーナーが押す。自分でマージしない**

このリポジトリは公開されている。鍵・ID・個人名・端末の固有名を書かない。
