# 06 プログラム・API仕様書

- 対象：Frontier CRM
- 基準日：2026-12-07
- 対象パス：`/home/owner/apps/FrontierCRM`
- 状態：ファイル一覧に基づく初版（ソース照合未完了）

## 1. 対象範囲・記載方針

提供された Ubuntu の一覧を基準とする。除外された `.git`、`node_modules`、`dist`、`__pycache__`、`.venv`、`venv` の内部は対象外。バックアップ（backups 配下および個別の .bak・.backup ファイル）は対象外。旧C#資産と一覧に残った自動生成物は対象に含める。役割は直近の分離作業で確認した設計およびファイル名からの推定を含む。全ソースの実装・呼び出し関係・稼働状況は未照合であり、APIのURL、HTTPメソッド、引数、戻り値、権限は確定記載しない。環境変数や個人情報の値は掲載しない。

## 2. システム構成

| ディレクトリ | 役割 |
|---|---|
| `frontend-common` | Vue 3・TypeScript・Viteによる共通画面 |
| `backend-firestore` | Firestore版API |
| `backend-postgres` | PostgreSQL版API |
| `firebase-auth` | Firebase認証関連 |
| `migration` | データ移行・変換・検証 |
| `database` | 取込用データ |
| `docs` | 仕様書 |
| `backend-C#` | 旧C#開発資産。現行採用対象外 |
| `.vscode` | 開発環境設定 |

### 2.1 データアクセス方針

業務画面は共通APIを経由し、Firestore版・PostgreSQL版の実装を分離する方針。Firebase Authenticationを認証に使用する。現状の `useAppState.ts` と `useAppAuth.ts` には画面設定・ログアウト履歴のFirestore直接アクセスが残っているため、全処理がAPI経由になっているとは扱わない。

```text
frontend-common (Vue)
  ├─ adminApi.ts → DB別バックエンド → Firestore / PostgreSQL
  ├─ Firebase Authentication
  └─ 画面設定・ログアウト履歴（現状Firestore直接アクセス）
```

## 3. ファイルツリー・各ファイルの役割

各ファイルの右側に役割を記載する。ソース未照合の説明は暫定とする。

```text
FrontierCRM/
├── .dockerignore  — Dockerビルド除外設定
├── .gitignore  — Git管理除外設定
├── .vscode/
│   └── settings.json  — VS Code設定
├── Dockerfile  — コンテナビルド定義（対象は要確認）
├── Dockerfile.postgres  — PostgreSQL版コンテナビルド定義
├── backend-C#/
│   └── FrontierCRM.Api/
│       ├── FrontierCRM.Api.csproj  — 旧.NETプロジェクト定義
│       ├── FrontierCRM.Api.http  — HTTPリクエスト試験定義
│       ├── Program.cs  — 旧API起動・処理入口
│       ├── Properties/
│       │   └── launchSettings.json  — 開発起動設定
│       ├── appsettings.Development.json  — 開発環境設定
│       ├── appsettings.json  — アプリ設定
│       ├── bin/
│       │   └── Debug/
│       │       └── net8.0/
│       └── obj/
│           ├── Debug/
│           │   └── net8.0/
│           │       ├── .NETCoreApp,Version=v8.0.AssemblyAttributes.cs  — 自動生成フレームワーク属性
│           │       ├── FrontierCRM.Api.AssemblyInfo.cs  — 自動生成アセンブリ情報
│           │       ├── FrontierCRM.Api.AssemblyInfoInputs.cache  — 生成入力キャッシュ
│           │       ├── FrontierCRM.Api.GeneratedMSBuildEditorConfig.editorconfig  — 自動生成ビルド設定
│           │       ├── FrontierCRM.Api.GlobalUsings.g.cs  — 自動生成using宣言
│           │       ├── FrontierCRM.Api.assets.cache  — 依存資産キャッシュ
│           │       ├── FrontierCRM.Api.csproj.AssemblyReference.cache  — 参照キャッシュ
│           │       ├── ref/
│           │       └── refint/
│           ├── FrontierCRM.Api.csproj.nuget.dgspec.json  — NuGet依存グラフ
│           ├── FrontierCRM.Api.csproj.nuget.g.props  — NuGet生成プロパティ
│           ├── FrontierCRM.Api.csproj.nuget.g.targets  — NuGet生成ターゲット
│           ├── project.assets.json  — 依存解決結果
│           └── project.nuget.cache  — NuGet復元キャッシュ
├── backend-firestore/
│   ├── .env  — 環境変数・接続設定（機密情報の値は記載しない）
│   ├── package-lock.json  — 依存バージョン固定
│   ├── package.json  — 依存関係・実行スクリプト
│   ├── src/
│   │   ├── admin-auth.ts  — 管理者認証・認可関連
│   │   ├── companies.ts  — 会社情報関連API
│   │   ├── dashboard.ts  — ダッシュボード関連API
│   │   ├── dealer-master.ts  — 販売店マスター関連API
│   │   ├── delivery-categories.ts  — 納品区分関連API
│   │   ├── employees.ts  — 社員関連API
│   │   ├── firebase.ts  — Firebase接続・初期化
│   │   ├── index.ts  — バックエンド起動・API入口
│   │   ├── sales-areas.ts  — 営業エリア関連API
│   │   └── software.ts  — ソフトマスター関連API
│   └── tsconfig.json  — TypeScriptコンパイル設定
├── backend-postgres/
│   ├── .env  — 環境変数・接続設定（機密情報の値は記載しない）
│   ├── package-lock.json  — 依存バージョン固定
│   ├── package.json  — 依存関係・実行スクリプト
│   ├── src/
│   │   ├── admin-auth.ts  — 管理者認証・認可関連
│   │   ├── companies.ts  — 会社情報関連API
│   │   ├── dashboard.ts  — ダッシュボード関連API
│   │   ├── dealer-master.ts  — 販売店マスター関連API
│   │   ├── delivery-categories.ts  — 納品区分関連API
│   │   ├── employees.ts  — 社員関連API
│   │   ├── index.ts  — バックエンド起動・API入口
│   │   ├── postgres-conn.ts  — PostgreSQL接続管理
│   │   ├── routes.ts  — APIルート定義
│   │   ├── sales-areas.ts  — 営業エリア関連API
│   │   ├── software.ts  — ソフトマスター関連API
│   │   └── user-data.ts  — ユーザー別データ関連処理
│   └── tsconfig.json  — TypeScriptコンパイル設定
├── compose.yaml  — コンテナ構成・起動設定
├── database/
│   ├── FEA_hyoujun-20260714110123.csv  — 元データCSV（内容要確認）
│   ├── cities_import_plan.json  — 市区町村取込計画データ
│   └── cities_source_utf8.csv  — 市区町村取込元CSV
├── docs/
│   ├── 01_system/
│   │   └── 01_システム全体仕様書.md  — システム全体仕様
│   ├── 02_business-flow/
│   │   └── 02_業務フロー仕様書.md  — 業務フロー仕様
│   ├── 03_functions/
│   │   └── 03_機能一覧・権限仕様書.md  — 機能・権限仕様
│   ├── 04_screens/
│   │   ├── 04-00_画面一覧・画面仕様書.md  — 画面一覧・共通仕様
│   │   ├── 04-01_ログイン画面仕様書.md  — ログイン仕様
│   │   ├── 04-02_ダッシュボード画面仕様書.md  — ダッシュボード仕様
│   │   ├── 04-03-01_社員管理画面仕様書.md  — 社員管理仕様
│   │   ├── 04-03-02 営業エリア管理画面仕様書.md  — 営業エリア管理仕様
│   │   ├── 04-03-03 ソフト管理画面仕様書.md  — ソフト管理仕様
│   │   ├── 04-03-04 納品区分管理画面仕様書.md  — 納品区分管理仕様
│   │   └── 04-03_管理者設定画面.md  — 管理者設定仕様
│   ├── 05_database/
│   │   ├── 05_データベース仕様書 RDB.md  — RDB仕様
│   │   └── 05_データベース仕様書.md  — DB仕様
│   ├── 06_programs/
│   │   └── 06_プログラム・API仕様書.md  — 本書
│   ├── 07_tests-migration/
│   │   └── 07_テスト・移行仕様書.md  — テスト・移行仕様
│   └── 引継ぎ用.md  — 開発引継ぎ資料
├── firebase-auth/
│   ├── package-lock.json  — 依存バージョン固定
│   ├── package.json  — 認証プログラム依存関係・スクリプト
│   ├── src/
│   │   └── index.ts  — Firebase認証関連プログラム入口
│   └── tsconfig.json  — TypeScript設定
├── frontend-common/
│   ├── .env.local  — フロントエンド環境変数
│   ├── .gitignore  — Git管理除外設定
│   ├── index.html  — HTML入口
│   ├── package-lock.json  — 依存バージョン固定
│   ├── package.json  — 依存関係・ビルドスクリプト
│   ├── public/
│   │   ├── favicon.svg  — サイトアイコン
│   │   ├── icons.svg  — SVGアイコン素材
│   │   └── images/
│   │       ├── favicon.png  — PNGサイトアイコン
│   │       ├── icon-192x192.png  — 192pxアプリアイコン
│   │       └── icon-512x512.png  — 512pxアプリアイコン
│   ├── scripts/
│   │   ├── add-password-flag.mjs  — パスワード関連フラグ追加
│   │   ├── migrate-user-branch.mjs  — ユーザー営業所データ移行
│   │   ├── prepare-cities.mjs  — 市区町村データ準備
│   │   ├── prepare-dealer-master.mjs  — 販売店マスター準備
│   │   ├── prepare-delivery-categories.mjs  — 納品区分準備
│   │   ├── prepare-sales-areas.mjs  — 営業エリア準備
│   │   └── prepare-users.mjs  — ユーザーデータ準備
│   ├── src/
│   │   ├── App.vue  — アプリ全体の画面構成・イベント連携
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── AppHeader.vue  — ヘッダー・メニュー・保存ボタン表示
│   │   │   ├── CompanyTabSettings.css  — 会社タブ上限設定の外観
│   │   │   ├── CompanyTabSettings.vue  — 会社タブ上限設定
│   │   │   ├── CompanyWorkspaceTabs.vue  — 会社検索・会社詳細タブ表示
│   │   │   ├── GoogleCalendarModal.css  — Googleカレンダー関連モーダルの外観
│   │   │   ├── GoogleCalendarModal.vue  — Googleカレンダー関連モーダル
│   │   │   ├── MessageModal.css  — 共通メッセージ・確認モーダルの外観
│   │   │   ├── MessageModal.vue  — 共通メッセージ・確認モーダル
│   │   │   ├── ReauthModal.css  — 再認証モーダルの外観
│   │   │   ├── ReauthModal.vue  — 再認証モーダル
│   │   │   ├── SideMenu.css  — サイドメニューの外観
│   │   │   ├── SideMenu.vue  — サイドメニュー
│   │   │   ├── common/
│   │   │   │   ├── IframeSettings.css  — iframe設定の外観
│   │   │   │   ├── IframeSettings.vue  — iframe設定
│   │   │   │   ├── WidgetBoard.css  — ウィジェット配置・表示の外観
│   │   │   │   ├── WidgetBoard.vue  — ウィジェット配置・表示
│   │   │   │   ├── WidgetSettings.css  — ウィジェット設定の外観
│   │   │   │   ├── WidgetSettings.vue  — ウィジェット設定
│   │   │   │   └── WidgetTypes.ts  — ウィジェット関連型定義
│   │   │   └── useCompanyRoute.ts  — 会社画面の遷移関連処理
│   │   ├── composables/
│   │   │   ├── useAppAuth.ts  — 認証監視・ログイン・ログアウト・再認証
│   │   │   ├── useAppState.ts  — 画面設定・会社タブ状態の保存復元
│   │   │   ├── useCompanyColumnResize.ts  — 会社一覧列幅変更
│   │   │   ├── useCompanyColumns.ts  — 会社一覧列定義
│   │   │   ├── useCompanyHeader.ts  — 選択会社のヘッダー情報取得
│   │   │   ├── useCompanySearch.ts  — 会社検索処理
│   │   │   ├── useCompanySearchData.ts  — 会社検索データ取得・管理
│   │   │   ├── useCompanySearchFormat.ts  — 会社検索表示値整形
│   │   │   ├── useCompanySearchLayout.ts  — 会社検索レイアウト管理
│   │   │   ├── useCompanySearchLinks.ts  — 会社検索リンク関連処理
│   │   │   ├── useCompanySearchPagination.ts  — 会社検索ページ分割
│   │   │   ├── useCompanySearchSettings.ts  — 会社検索設定管理
│   │   │   ├── useCompanySort.ts  — 会社一覧並べ替え
│   │   │   ├── useCompanyTabs.ts  — 会社詳細タブの状態・上限・開閉管理
│   │   │   └── useGoogleMaps.ts  — Google Maps関連処理
│   │   ├── data/
│   │   │   ├── adminApi.ts  — 共通API呼び出し窓口
│   │   │   ├── dealerMaster.ts  — 販売店マスター関連データ
│   │   │   └── prefectures.ts  — 都道府県データ
│   │   ├── env.d.ts  — 環境変数等の型宣言
│   │   ├── firebase.ts  — クライアントFirebase初期化
│   │   ├── main.ts  — Vueアプリ起動
│   │   ├── style.css  — 共通スタイル（適用範囲は要確認）
│   │   ├── styles/
│   │   │   ├── AppHeader.css  — ヘッダーの外観
│   │   │   ├── CompanyWorkspaceTabs.css  — 会社タブの外観
│   │   │   ├── app.css  — アプリ全体のレイアウト
│   │   │   └── theme.css  — 共通テーマ・色等の定義
│   │   └── views/
│   │       ├── Search/
│   │       │   ├── CompanySearch.css  — 会社検索画面の外観
│   │       │   ├── CompanySearch.vue  — 会社検索画面
│   │       │   ├── CompanySearchFilter.css  — 検索条件パネルの外観
│   │       │   ├── CompanySearchFilter.vue  — 検索条件パネル
│   │       │   ├── CompanySearchSettings.css  — 検索設定の外観
│   │       │   ├── CompanySearchSettings.vue  — 検索設定
│   │       │   ├── CompanySearchTable.css  — 検索結果一覧の外観
│   │       │   ├── CompanySearchTable.vue  — 検索結果一覧
│   │       │   ├── CompanySearchToolbar.css  — 検索操作ツールバーの外観
│   │       │   └── CompanySearchToolbar.vue  — 検索操作ツールバー
│   │       ├── admin/
│   │       │   ├── AdminPage.css  — 管理者設定画面の外観
│   │       │   ├── AdminPage.vue  — 管理者設定画面
│   │       │   ├── dealerMaster/
│   │       │   │   ├── DealerMaster.css  — 販売店マスター管理の外観
│   │       │   │   └── DealerMaster.vue  — 販売店マスター管理
│   │       │   ├── delivery/
│   │       │   │   ├── Delivery.css  — 納品区分管理の外観
│   │       │   │   ├── Delivery.vue  — 納品区分管理
│   │       │   │   ├── DeliveryModal.css  — 納品区分登録編集モーダルの外観
│   │       │   │   └── DeliveryModal.vue  — 納品区分登録編集モーダル
│   │       │   ├── employee/
│   │       │   │   ├── Employee.css  — 社員管理の外観
│   │       │   │   ├── Employee.vue  — 社員管理
│   │       │   │   ├── EmployeeModal.css  — 社員登録編集モーダルの外観
│   │       │   │   └── EmployeeModal.vue  — 社員登録編集モーダル
│   │       │   ├── salesArea/
│   │       │   │   ├── SalesArea.css  — 営業エリア管理の外観
│   │       │   │   ├── SalesArea.vue  — 営業エリア管理
│   │       │   │   └── components/
│   │       │   │       ├── AreaList.css  — 営業エリア一覧の外観
│   │       │   │       ├── AreaList.vue  — 営業エリア一覧
│   │       │   │       ├── PrefSettings.css  — 都道府県設定の外観
│   │       │   │       └── PrefSettings.vue  — 都道府県設定
│   │       │   └── software/
│   │       │       ├── Software.css  — ソフトマスター管理の外観
│   │       │       ├── Software.vue  — ソフトマスター管理
│   │       │       ├── SoftwareModal.css  — ソフト登録編集モーダルの外観
│   │       │       └── SoftwareModal.vue  — ソフト登録編集モーダル
│   │       ├── company/
│   │       │   ├── CompanyPage.css  — 会社詳細画面・共通ファイル枠の外観
│   │       │   ├── CompanyPage.vue  — 会社詳細画面・共通ファイル枠
│   │       │   ├── basic/
│   │       │   │   ├── BasicInfo.css  — 会社基本情報の外観
│   │       │   │   └── BasicInfo.vue  — 会社基本情報
│   │       │   ├── contacts/
│   │       │   │   ├── Contacts.css  — 担当者情報の外観
│   │       │   │   └── Contacts.vue  — 担当者情報
│   │       │   ├── deliveries/
│   │       │   │   ├── Deliveries.css  — 納品情報の外観
│   │       │   │   └── Deliveries.vue  — 納品情報
│   │       │   ├── legacy/
│   │       │   │   ├── LegacyInfo.css  — 旧システム情報の外観
│   │       │   │   └── LegacyInfo.vue  — 旧システム情報
│   │       │   └── visits/
│   │       │       ├── VisitHistory.css  — 訪問履歴の外観
│   │       │       └── VisitHistory.vue  — 訪問履歴
│   │       ├── dashboard/
│   │       │   ├── Dashboard.css  — ダッシュボードの外観
│   │       │   └── Dashboard.vue  — ダッシュボード
│   │       └── login/
│   │           ├── LoginView.vue  — ログイン画面
│   │           ├── login.css  — ログイン画面の外観
│   │           └── login.ts  — ログイン処理
│   ├── tsconfig.json  — TypeScript設定
│   └── vite.config.ts  — Vite設定
└── migration/
    ├── .env  — 移行用環境変数・接続設定
    ├── .gitignore  — Git管理除外設定
    ├── data/
    │   ├── utf_ken_all.csv  — 郵便番号元データCSV
    │   └── utf_ken_all.zip  — 郵便番号元データ圧縮ファイル
    ├── inspect/
    │   ├── audit-visit-users.ts  — 訪問担当者監査
    │   ├── compare-visit-history.ts  — 訪問履歴比較
    │   ├── inspect-company-collections.ts  — 会社コレクション確認
    │   ├── inspect-company-fields.ts  — 会社項目確認
    │   ├── inspect-company-samples.ts  — 会社サンプル確認
    │   ├── inspect-converted-company-fields.ts  — 変換済会社項目確認
    │   ├── inspect-counts.ts  — 件数確認
    │   ├── inspect-delivery-categories.ts  — 納品区分確認
    │   ├── inspect-employee-users.ts  — 社員・ユーザー確認
    │   ├── inspect-firestore-city-parent.ts  — 市区町村親階層確認
    │   ├── inspect-firestore-city-relations.ts  — 市区町村関連確認
    │   ├── inspect-firestore-counts.ts  — Firestore件数確認
    │   ├── inspect-firestore-employee-code-issues.ts  — 社員コード問題確認
    │   ├── inspect-firestore-employee-collections.ts  — 社員コレクション確認
    │   ├── inspect-firestore-employee-details.ts  — 社員詳細確認
    │   ├── inspect-firestore-employee-relations.ts  — 社員関連確認
    │   ├── inspect-firestore-master-counts.ts  — マスター件数確認
    │   ├── inspect-firestore-master-relations.ts  — マスター関連確認
    │   ├── inspect-firestore-schema.ts  — Firestore構造確認
    │   ├── inspect-firestore-software-duplicates.ts  — ソフト重複確認
    │   ├── inspect-mapped-companies.ts  — 照合済会社確認
    │   ├── inspect-mapping.ts  — 対応表確認
    │   ├── inspect-memos.ts  — 備考確認
    │   ├── inspect-related-collections.ts  — 関連コレクション確認
    │   ├── inspect-schema.ts  — DB構造確認
    │   ├── inspect-software-mapping.ts  — ソフト対応表確認
    │   ├── inspect-software-match.ts  — ソフト照合確認
    │   ├── inspect-unresolved-history.ts  — 未解決履歴確認
    │   ├── inspect-unresolved-user-matches.ts  — 未解決ユーザー照合確認
    │   ├── inspect-unresolved-users.ts  — 未解決ユーザー確認
    │   └── inspect-visit-shape.ts  — 訪問履歴データ構造確認
    ├── package-lock.json  — 依存バージョン固定
    ├── package.json  — 移行プログラム依存関係・実行定義
    ├── src/
    │   ├── 001_prepare_masters.sql  — マスター準備SQL
    │   ├── 002_create_crm_tables.sql  — CRMテーブル作成SQL
    │   ├── 003_insert_initial_master_data.sql  — 初期マスターデータ登録SQL
    │   ├── add-is-employee.ts  — 社員判定項目追加
    │   ├── add-software-visible.ts  — ソフト表示項目追加
    │   ├── add-visit-user-name.ts  — 訪問担当者名項目追加
    │   ├── check-delivery-fields.ts  — 納品項目確認
    │   ├── config.ts  — 移行設定
    │   ├── convert-delivery-fields.ts  — 納品項目変換
    │   ├── database.ts  — 移行元DB接続関連
    │   ├── firebase.ts  — Firebase接続関連
    │   ├── index.ts  — 移行プログラム入口
    │   ├── migrate-firestore-employees.ts  — Firestore社員移行
    │   ├── migrate-firestore-masters.ts  — Firestoreマスター移行
    │   ├── migration/
    │   │   ├── build-company-mapping.ts  — 会社ID対応表構築
    │   │   ├── convert-companies.ts  — 会社データ変換
    │   │   ├── convert-contacts.ts  — 担当者データ変換
    │   │   ├── convert-date.ts  — 日付変換
    │   │   ├── convert-deliveries.ts  — 納品データ変換
    │   │   ├── convert-legacy-data.ts  — 旧データ変換
    │   │   ├── convert-office-notices.ts  — 営業所連絡事項変換
    │   │   ├── convert-visits.ts  — 訪問履歴変換
    │   │   ├── load-dealers.ts  — 販売店データ読込
    │   │   ├── load-mappings.ts  — 対応表読込
    │   │   ├── load-source-companies.ts  — 移行元会社データ読込
    │   │   ├── load-source-visits.ts  — 移行元訪問履歴読込
    │   │   ├── load-users.ts  — ユーザーデータ読込
    │   │   ├── migrate-office-notices.ts  — 営業所連絡事項移行
    │   │   ├── prepare-migration-data.ts  — 移行データ準備
    │   │   ├── resolve-dealer.ts  — 販売店照合
    │   │   ├── resolve-user.ts  — 担当者照合
    │   │   ├── select-company-source.ts  — 会社データ採用元選択
    │   │   ├── validate-migration-data.ts  — 移行データ検証
    │   │   ├── write-companies.ts  — 会社データ書込
    │   │   ├── write-migration.ts  — 移行データ書込
    │   │   └── write-office-notices.ts  — 営業所連絡事項書込
    │   ├── postgres/
    │   │   ├── check-sales-data.ts  — 営業データ確認
    │   │   ├── import-all-sales.ts  — 営業データ一括取込
    │   │   └── write-postgres-migration.ts  — PostgreSQLへの移行データ書込
    │   ├── postgres.ts  — PostgreSQL接続関連
    │   ├── register-prefectures-master.ts  — 都道府県マスター登録
    │   ├── register-software-master.ts  — ソフトマスター登録
    │   ├── split-users.ts  — ユーザーデータ分離
    │   ├── test-connection.ts  — 接続確認
    │   └── update-dealer-master.ts  — 販売店マスター更新
    └── tsconfig.json  — TypeScript設定
```


## 4. 主要プログラムの連携

| 呼び出し元・構成元 | 関連先 | 役割 |
|---|---|---|
| App.vue | AppHeader.vue | ヘッダー表示・操作イベント |
| App.vue | CompanyWorkspaceTabs.vue / useCompanyTabs.ts | 会社タブ表示・状態管理 |
| App.vue | useAppAuth.ts / useAppState.ts | 認証・画面設定保存復元 |
| App.vue | useCompanyHeader.ts | 選択会社のヘッダー情報取得 |
| useCompanyHeader.ts | data/adminApi.ts | 会社情報取得 |
| CompanyPage.vue | BasicInfo.vue / Contacts.vue / Deliveries.vue / LegacyInfo.vue / VisitHistory.vue | 会社詳細の各情報表示 |
| AppHeader.vue | styles/AppHeader.css | ヘッダーのスタイル |
| CompanyWorkspaceTabs.vue | styles/CompanyWorkspaceTabs.css | タブのスタイル |

会社詳細の直接編集・変更検知・保存処理、添付ファイルの実際のアップロード・永続化は今回の分離時点では未実装。保存ボタンの表示と添付枠の追加は実装済みの設計だが、実機確認は別途必要。

## 5. API仕様（今後のソース照合対象）

両バックエンドの `admin-auth.ts`、`companies.ts`、`dashboard.ts`、`dealer-master.ts`、`delivery-categories.ts`、`employees.ts`、`sales-areas.ts`、`software.ts` を中心に、共通APIとの対応を確認する。PostgreSQL版の `routes.ts`、`user-data.ts` および各 `index.ts` も確認対象とする。エンドポイント単位の仕様は未確定。

## 6. ビルド・保守

### 6.1 共通フロントエンド

```bash
cd /home/owner/apps/FrontierCRM/frontend-common && npm run build
```

### 6.2 PostgreSQL版バックエンド

```bash
cd /home/owner/apps/FrontierCRM/backend-postgres && npm run build
```

VueとCSSは分離して管理する。構成変更時は本書の役割付きファイルツリー・関連性を更新する。旧資産やバックアップの削除可否は本書では判断しない。
