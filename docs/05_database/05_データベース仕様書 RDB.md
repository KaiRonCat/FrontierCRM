# 05 データベース仕様書

- 文書名：データベース仕様書
- システム名：FrontierCRM『かすたま～』
- データベース：PostgreSQL
- 状態：設計検討中

## 1. 目的

### 1-1. 作成目的

旧営業DB・旧顧客DBの情報を統合し、新システムのデータベース構成を定義する。

主に以下の業務情報を管理する。

1. 会社・営業先・顧客情報
2. 担当者・連絡先情報
3. 営業活動・訪問履歴
4. 納品物・ソフトウェア・契約・保守情報
5. ファイル・書類情報
6. マスター情報
7. ユーザー・権限・システム管理情報

## 2. データベース設計の基本方針

### 2-1. データベース

- データベースはPostgreSQLを使用する。
- 会社情報は会社単位で管理する。
- 本社・支店・営業所はそれぞれ別の会社レコードとする。
- 営業先と顧客は別々の会社データとして重複登録しない。
- 会社が営業先から顧客になっても、同じ会社IDを使用する。
- 通常の削除は論理削除とする。
- 論理削除されたデータの物理削除は管理者が行う。
- ファイル本体はFirebase Storageに保存し、PostgreSQLにはファイルの管理情報を保存する。

### 2-2. テーブル設計

- 基本情報と履歴情報は、必要に応じてテーブルを分ける。
- 納品物は、ソフトウェア・ハードウェア・付属品・消耗品・保守情報を共通の `company_deliveries` テーブルで管理する。
- 分類や選択肢など、共通して使用する情報はマスターテーブルで管理する。
- 共通テーブルには、分類によって使用する項目が異なる場合でも、必要となるカラムをあらかじめ用意する。
- 分類ごとに使用する入力項目を設定できるようにする。
- 主キーは原則として `BIGINT GENERATED ALWAYS AS IDENTITY` による自動採番とする。
- 外部キーは参照先テーブルの主キーを使用する。
- テーブル名・カラム名は英小文字のスネークケースとする。
- 日時は原則として `TIMESTAMPTZ` を使用する。
- 論理削除は原則として `deleted_at` に削除日時を保存する。

## 3. 会社情報テーブル companies

### 3-1. テーブルの役割

- 会社の基本情報を管理する。
- 営業先・顧客・販売店などの会社情報を管理する。
- 販売元は `dealer_master` の名称を使用し、会社情報に保存する。
- 会社の住所をもとに市町村・営業エリア・担当者を判断する。

### 3-2. カラム構成

| カラム名 | PostgreSQL型 | 内容・参照先 |
|---|---|---|
| `id` | BIGINT IDENTITY | 会社ID・主キー |
| `name` | VARCHAR(255) | 会社名 |
| `kana` | VARCHAR(255) | 会社名カナ |
| `postal_code` | VARCHAR(20) | 郵便番号 |
| `address1` | VARCHAR(255) | 住所1 |
| `address2` | VARCHAR(255) | 住所2 |
| `tel` | VARCHAR(50) | 電話番号 |
| `fax` | VARCHAR(50) | FAX番号 |
| `rep_name` | VARCHAR(255) | 代表者名 |
| `shitei_koujou` | VARCHAR(255) | 指定工場 |
| `ninshou_koujou` | VARCHAR(255) | 認証工場 |
| `shinkoukai` | VARCHAR(255) | 振興会 |
| `group_name` | VARCHAR(255) | 車体組合、JUなど |
| `denwachou` | VARCHAR(255) | 電話帳 |
| `url` | TEXT | 会社ホームページURL |
| `rank` | VARCHAR(10) | 会社見込みランク |
| `software_id` | BIGINT | 整備ソフトID（`software.id`参照） |
| `software_start_date` | TIMESTAMPTZ | 整備ソフト契約開始日 |
| `software_years` | NUMERIC(5,2) | 整備ソフト契約期間（年数） |
| `software_end_date` | TIMESTAMPTZ | 整備ソフト契約終了日 |
| `b_software_id` | BIGINT | 鈑金ソフトID（`software.id`参照） |
| `sales_note` | TEXT | 営業側備考 |
| `customer_note` | TEXT | 顧客備考 |
| `dealer` | VARCHAR(255) | 販売元名 |
| `delivery_date` | TIMESTAMPTZ | 会社の初回納品日 |
| `calendar_quantity` | INTEGER | カレンダー配布数量 |
| `party_id` | BIGINT | 旧システム関連ID |
| `created_at` | TIMESTAMPTZ | 登録日時 |
| `updated_at` | TIMESTAMPTZ | 更新日時 |
| `deleted_at` | TIMESTAMPTZ | 削除日時 |

### 3-3. 主キー・外部キー

- 主キー：`id`
- 外部キー：`software_id` → `software.id`
- 外部キー：`b_software_id` → `software.id`
- `dealer` は販売元名を文字列で保存し、`dealer_master` への外部キーは設定しない。
- `party_id` は旧システムとの対応確認に使用する。

### 3-4. 会社区分の管理

- 会社ごとの販売元名は `dealer_master` から選択する。
- `companies.dealer` には、選択した販売元名を文字列として保存する。
- `companies.dealer_id` は使用しない。
- 会社区分は `companies.dealer` の値をもとに判断する。

### 3-5. 運用上の補足

- 会社ごとに販売元を1つ設定する。
- 販売元は `dealer_master` から選択する。
- 販売元が未設定の場合の値は、画面・登録処理側で統一する。
- 会社の初回納品日は `delivery_date` で管理する。個別の納品物の日付は `company_deliveries` で管理する。
- 本社・支店などは、それぞれ別の会社レコードとして登録する。
- 営業エリアは `cities` と `sales_area_cities` の関連から取得する。

※ `prefecture_code`、`city_id`、`address_area`、`address_number`、`building`、`mobile`、`b_software_start_date`、`b_software_years`、`b_software_end_date` は、現行データで確認できていないため、このテーブルのカラムには含めない。

## 4. 会社担当者テーブル company_contacts

### 4-1. テーブルの役割

- 会社に所属する担当者や連絡先を管理する。
- 1社に複数人の担当者を登録できる。

### 4-2. カラム構成

| カラム名 | PostgreSQL型 | 内容 |
|---|---|---|
| `id` | BIGINT IDENTITY | 担当者ID・主キー |
| `company_id` | BIGINT | 会社ID（`companies.id`参照） |
| `name` | VARCHAR(255) | 氏名 |
| `role` | VARCHAR(255) | 役割 |
| `mobile` | VARCHAR(50) | 携帯電話番号 |

### 4-3. 主キー・外部キー

- 主キー：`id`
- 外部キー：`company_id` → `companies.id`

### 4-4. 補足

- 1社に複数人の担当者を登録できる。
- 顧客側の担当者と、自社側の営業担当者は区別して管理する。
- `department`、`post`、`phone`、`email`、`created_at`、`updated_at` は現行データで確認できていないため、現行カラムとしては定義しない。
- `mobile` は現行データに存在するが、確認できた値はNULLである。

## 5. ファイル管理テーブル files

### 5-1. テーブルの役割

- 会社に関連する名刺、契約書、見積書、配置図、PDFなどのファイルを管理する。
- ファイル本体はFirebase Storageに保存する。

### 5-2. カラム構成

現在、現行データにファイル管理用のテーブルは存在しない。

ファイル管理機能のデータ構成は未確定とし、現時点ではカラムを確定しない。

- ファイル本体：Firebase Storage
- ファイル管理情報：PostgreSQLで管理する予定
- 保存先のキーや参照情報の具体的な構成：今後決定する

※ R2の保存キーやURLを現行データのカラムとして扱わない。

## 6. 納品物管理テーブル company_deliveries

### 6-1. テーブルの役割

- 会社に関係する納品物・導入ソフトウェア・ハードウェア・付属品・消耗品・保守情報・契約情報を一元管理する。

### 6-2. 基本方針

- 営業先・顧客のどちらにも登録できる。
- 営業先から顧客になっても同じ会社IDを使用する。
- ソフトウェアも納品物として管理する。
- ハードウェアは1台につき1レコードとする。
- 複数台ある場合はレコードを複数登録する。数量カラムは設けない。
- 付属品・消耗品も同じテーブルに登録する。
- 納品日が新しいものから表示する。
- 納品日が未入力のものは、日付入力済みのレコードの後に表示する。
- 登録者・更新者のカラムは設けず、`created_at` と `updated_at` で日時を管理する。

### 6-3. 共通カラムと入力項目の考え方

- `company_deliveries` は分類に関係なく共通のカラムを持つ。
- 基本的に、すべてのカラムが入力項目になりうる。
- 分類マスター `delivery_categories` で、分類ごとに必要な入力項目を設定する。
- 分類マスターで項目の設定を無効にしても、保存済みの値はデータベースから削除しない。
- 画面上で非表示にするだけとし、再び有効にすれば過去の値を表示できるようにする。

### 6-4. カラム構成

| カラム名 | PostgreSQL型 | 内容・参照先 |
|---|---|---|
| `id` | BIGINT IDENTITY | 納品物ID・主キー |
| `company_id` | BIGINT | 会社ID（`companies.id`参照） |
| `category_id` | BIGINT | 納品物分類ID（`delivery_categories.id`参照） |
| `delivery_date` | TIMESTAMPTZ | 個別の納品日 |
| `start_date` | TIMESTAMPTZ | 保証・契約開始日 |
| `end_date` | TIMESTAMPTZ | 保証・契約終了日 |
| `years` | NUMERIC(5,2) | 保証・契約期間（年数） |
| `amount` | NUMERIC(14,2) | 金額 |
| `has_maintenance` | BOOLEAN | 保守の有無 |
| `created_at` | TIMESTAMPTZ | 登録日時 |
| `updated_at` | TIMESTAMPTZ | 更新日時 |
| `deleted_at` | TIMESTAMPTZ | 削除日時 |

### 6-5. 主キー・外部キー

- 主キー：`id`
- 外部キー：`company_id` → `companies.id`
- 外部キー：`category_id` → `delivery_categories.id`

### 6-6. 運用上の補足

以下のカラムは現行データで確認できていないため、現行カラムとしては定義しない。

`item_name`、`maker`、`software_id`、`model_number`、`serial_number`、`contract_type`、`fee_type`、`ownership`、`first_delivery_date`、`dealer_id`、`calendar_quantity`、`customer_note`

## 7. 分類マスター delivery_categories

### 7-1. 役割

- 納品物の分類と、分類ごとの入力項目表示設定を管理する。
- 分類ごとに入力項目の使用・非使用を設定する。

### 7-2. カラム構成

| カラム名 | PostgreSQL型 | 内容 |
|---|---|---|
| `id` | BIGINT IDENTITY | 分類ID・主キー |
| `category_name` | VARCHAR(255) | 分類名 |
| `sort_no` | INTEGER | 表示順 |
| `show_item_name` | BOOLEAN | 商品・機器名称を使用するか |
| `show_delivery_date` | BOOLEAN | 納品日を使用するか |
| `show_maker` | BOOLEAN | メーカー名を使用するか |
| `show_software_id` | BOOLEAN | ソフトウェアマスターを使用するか |
| `show_model_number` | BOOLEAN | 品番を使用するか |
| `show_serial_number` | BOOLEAN | 製造番号を使用するか |
| `show_start_date` | BOOLEAN | 保証・契約開始日を使用するか |
| `show_years` | BOOLEAN | 保証・契約期間を使用するか |
| `show_end_date` | BOOLEAN | 保証・契約終了日を使用するか |
| `show_contract_type` | BOOLEAN | 契約区分を使用するか |
| `show_fee_type` | BOOLEAN | 料金区分を使用するか |
| `show_amount` | BOOLEAN | 金額を使用するか |
| `show_has_maintenance` | BOOLEAN | 保守あり・なしを使用するか |
| `show_ownership` | BOOLEAN | 所有区分を使用するか |
| `show_memo` | BOOLEAN | 備考を使用するか |
| `created_at` | TIMESTAMPTZ | 登録日時 |
| `updated_at` | TIMESTAMPTZ | 更新日時 |
| `deleted_at` | TIMESTAMPTZ | 削除日時 |

### 7-3. 運用ルール

- `id` を分類IDとして使用する。
- `company_id`、`category_id` は納品物データ側で管理し、分類マスターには保持しない。
- 各 `show_*` カラムは、TRUE＝表示・使用する、FALSE＝表示・使用しない、とする。
- 分類は原則として削除せず、使用しない場合は選択対象から外す。
- 分類ごとの項目表示設定は、開発側であらかじめ用意した共通カラムを対象とする。
- 管理者が自由に新しい項目を追加する方式ではない。
- 新しい入力項目が必要になった場合は、開発側でデータ構造と画面を変更する。
- 初期分類の名称・件数・表示順は、マスターの実データと照合して確定する。

### 7-4. ソフトウェアの管理

- ソフトウェアは `software` テーブルから選択する。
- メーカー名、ソフトウェア名、略称はマスターから取得する。
- これらはマスター管理のため、納品物側では編集できない。
- 自社製品・他社製品の区別も `software` の情報を使用する。
- `company_deliveries` に同じ情報を重複して持たせない。
- 会社ごとにメインとなるソフトウェアを登録し、それ以外のソフトウェアは備考欄に記載する。
- 他社ソフトウェアの契約終了時期を検索する対象は、メインとして登録したソフトウェアとする。
- 営業先から顧客になったときは、メインソフトウェアの登録内容を弊社ソフトウェアに更新する。
- 過去の他社ソフトウェアを別レコードとして残す必要はなく、必要に応じて備考に記録する。

### 7-5. ソフトウェアの契約区分と料金区分

契約区分と料金区分は別項目とする。

**契約区分**

初期候補の例：

- リース契約
- サブスク
- 一括

契約区分は固定選択肢に限定せず、自由入力できるようにする。入力済みの値を候補として再利用できる方式を想定する。

**料金区分**

- 月額
- 年額
- 一括

料金区分を選択したうえで金額を入力する。

### 7-6. ハードウェア・付属品・消耗品

- ハードウェアは1台につき1レコードとする。
- PCが3台あれば、3レコード登録する。
- メーカー名、機器名称、品番、製造番号、保証情報などを共通カラムで管理する。
- 機器の種類は最初から固定リストにせず、自由入力を基本とし、登録済みの種類を候補として再利用する方式を想定する。

所有区分：

- 弊社納品
- 顧客所有

付属品・消耗品も同じテーブルに登録する。

### 7-7. 保守情報

- 保守専用の別テーブルや専用の期間・金額カラムは設けない。
- 納品物の共通カラムを利用する。

使用する項目：

- 保守あり・なし
- 契約開始日
- 契約年数
- 契約終了日
- 料金区分
- 金額

### 7-8. 保証情報

保証情報について、以下の3項目を共通カラム候補に含める。

| 項目 | 内容 |
|---|---|
| 保証開始日 | 保証が始まる日 |
| 保証期間（年数） | 保証期間 |
| 保証終了日 | 保証が終了する日 |

これらは必ず使用する項目という意味ではない。必要な分類でのみ、分類マスターの入力項目設定で使用する。

### 7-9. 納品物の非表示・削除

- 納品物のデータをチェックボックスによって非表示にできるようにする。
- 非表示にしてもデータそのものは削除しない。
- 論理削除は管理者のみ可能とする。
- 物理削除は管理者が不要なデータを確認して行う。
- 非表示と論理削除の状態をどのようなカラムで管理するかは、今後確定する。

## 8. マスター・システム管理関連テーブル

### 8-1. ソフトウェアマスター software

#### 8-1-1. 管理方法

- テーブル名は `software` とする。
- マスター管理画面から登録・編集・論理削除を行う。
- 会社ごとのソフトウェア利用状況を選択するために使用する。

#### 8-1-2. カラム構成

| カラム名 | PostgreSQL型 | 内容 |
|---|---|---|
| `id` | BIGINT IDENTITY | ソフトウェアID・主キー |
| `maker` | VARCHAR(255) | メーカー名 |
| `code` | INTEGER | ソフトコード |
| `name` | VARCHAR(255) | ソフトウェア正式名称・選択肢名 |
| `name_short` | VARCHAR(255) | ソフトウェア略称・選択リスト表示名 |
| `type` | VARCHAR(50) | 自社製品・他社区分 |
| `purpose` | VARCHAR(50) | 整備・鈑金・両方の用途区分 |
| `sort_no` | INTEGER | 表示順 |
| `created_at` | TIMESTAMPTZ | 登録日時 |
| `deleted_at` | TIMESTAMPTZ | 削除日時 |

#### 8-1-3. 用途区分 purpose

| 値 | 表示先 |
|---|---|
| 整備 | 整備ソフトのコンボボックス |
| 鈑金 | 鈑金ソフトのコンボボックス |
| 両方 | 整備・鈑金両方のコンボボックス |

- `purpose` は単一の文字列で管理する。
- 「両方」は1つのソフトウェアデータを、整備・鈑金両方のコンボボックスに表示するための区分とする。

#### 8-1-4. 表示順 sort_no

- 1～99：導入ソフトウェア
- 100以降：状態などの選択肢
- 対象外・閉鎖・高齢・未確認・未使用・自作・Excelなどを管理する。

#### 8-1-5. 選択肢の取り扱い

- 「対象外」「閉鎖」「高齢」「未確認」などもソフトウェアマスターで管理する。
- 実際のソフトウェアではない選択肢について、該当しないメーカー名や区分はNULLとする。
- 「対象外」「閉鎖」「高齢」を選択した場合、会社のランクをNULLにする。
- 「未確認」を選択した場合、会社のランクをEにする。
- それ以外の選択肢では、会社のランクを自動変更しない。

#### 8-1-6. 会社情報との関連

- 会社ごとの整備ソフト・鈑金ソフトの利用状況は、会社情報の `software_id`、`b_software_id` で管理する。
- `companies.software_id`、`companies.b_software_id` から `software.id` を参照する。

#### 8-1-7. シェア率集計

- 導入ソフトだけを対象としたメーカー別シェア率を集計できること。
- 対象外・閉鎖・高齢・未確認・未使用・自作・Excelなどを含めた県内全体の集計ができること。
- 整備ソフトと鈑金ソフトを別々に集計できること。

#### 8-1-8. 旧システムからの移行

- 旧システムのVirusSoft情報も移行対象とする。
- VirusSoftの用途区分については継続検討とする。
- `code` は一意とする。登録・編集時に重複を確認する。

### 8-2. 販売元マスター dealer_master

#### 8-2-1. 管理方法

- テーブル名は `dealer_master` とする。
- マスター管理画面から登録・編集・削除を可能にする。
- 会社情報の販売元選択プルダウンに使用する。

#### 8-2-2. カラム構成

| カラム名 | PostgreSQL型 | 内容 |
|---|---|---|
| `id` | BIGINT IDENTITY | 販売元ID・主キー |
| `name` | VARCHAR(255) | 販売元名 |

#### 8-2-3. 初期マスター

- 販売元名を `name` に保存する。
- `id` はPostgreSQLで自動採番する。
- 旧システムの販売元コードを新システムの主キーとして使用しない。

#### 8-2-4. 会社情報との関連

- `companies.dealer` に販売元名を文字列で保存する。
- `companies.dealer_id` は使用しない。
- 会社区分は `companies.dealer` の値をもとに判断する。

#### 8-2-5. 移行時の取り扱い

- 旧DBの販売元コードを販売元名に変換して移行する。
- 旧コードと販売元名の対応関係は、移行処理側で管理する。

### 8-3. 都道府県マスター prefectures

**管理方式：TypeScript固定マスター（PostgreSQLには保存しない）**

目的：

- 会社住所に使用する都道府県コードと都道府県名を管理する。

| 項目名 | データ型 | 説明 |
|---|---|---|
| `code` | string | 都道府県コード（2桁） |
| `name` | string | 都道府県名 |

管理内容：

- データ件数：47件
- データの並び順：都道府県コード順
- データの定義場所：TypeScriptの固定マスターファイル
- データの取得元：アプリケーション内の固定データ
- PostgreSQLテーブル：作成しない
- 外部API：使用しない

備考：

- 都道府県は固定情報であり、通常の業務で追加・変更・削除する必要がないため、TypeScript側で管理する。

### 8-4. 市町村マスター cities

**テーブル名：`cities`**

目的：

- 会社住所に使用する市町村、および営業管理上の地区を管理する。
- 市町村を親、地区を子として管理できる構成とする。

#### 8-4-1. カラム構成

| カラム名 | PostgreSQL型 | 説明 |
|---|---|---|
| `id` | BIGINT IDENTITY | 市町村・地区ID・主キー |
| `parent_id` | BIGINT | 親となる市町村ID。親市町村の場合はNULL |
| `prefecture_code` | VARCHAR(2) | 都道府県コード |
| `base_city_code` | VARCHAR(5) | 元となる総務省市町村コード |
| `name` | VARCHAR(255) | 市町村名・地区名 |
| `user_id` | BIGINT | 担当者ID（`users.id`参照） |
| `enabled` | BOOLEAN | 有効・無効 |
| `created_at` | TIMESTAMPTZ | 登録日時 |
| `updated_at` | TIMESTAMPTZ | 更新日時 |

#### 8-4-2. 主キー・外部キー

- 主キー：`id`
- 外部キー：`parent_id` → `cities.id`
- 外部キー：`user_id` → `users.id`
- `prefecture_code` はTypeScript固定マスターの都道府県コードを使用する。

#### 8-4-3. 運用・関連仕様

- 市町村を親、営業管理上の地区を子として登録できる。
- 地区を設けた市町村は、元の市町村を通常の選択候補から外し、地区を選択できるようにする。
- 地区の追加・分割があっても、会社側の参照先は市町村・地区のIDで管理する。
- 1つの市町村・地区は複数の営業エリアに重複して割り当てない。
- 担当者の交代時は、市町村・地区の `user_id` を変更する。

### 8-5. 営業エリアマスター sales_areas

**テーブル名：`sales_areas`**

目的：

- 都道府県ごとに営業エリアを管理し、市町村・地区と紐付ける。

#### 8-5-1. カラム構成

| カラム名 | PostgreSQL型 | 説明 |
|---|---|---|
| `id` | BIGINT IDENTITY | 営業エリアID・主キー |
| `prefecture_code` | VARCHAR(2) | 都道府県コード |
| `name` | VARCHAR(255) | 営業エリア名 |
| `memo` | TEXT | 補足 |
| `enabled` | BOOLEAN | 有効・無効 |
| `created_at` | TIMESTAMPTZ | 登録日時 |
| `updated_at` | TIMESTAMPTZ | 更新日時 |

#### 8-5-2. 運用・関連仕様

- 営業エリアのデータは、CRMのマスター管理画面から登録する。
- 都道府県ごとに複数の営業エリアを設定できる。
- 営業エリアの担当者を直接設定するカラムは設けない。
- 市町村・地区との関連は `sales_area_cities` で管理する。

### 8-6. 営業エリア・市町村関連テーブル sales_area_cities

営業エリアと市町村・地区の関連を管理する中間テーブルとする。

営業エリアは複数の市町村・地区で構成されるため、`sales_areas` と `cities` は多対多の関連で管理する。

#### 8-6-1. カラム構成

| カラム名 | PostgreSQL型 | 説明 |
|---|---|---|
| `id` | BIGINT IDENTITY | 関連ID・主キー |
| `sales_area_id` | BIGINT | 営業エリアID（`sales_areas.id`参照） |
| `city_id` | BIGINT | 市町村・地区ID（`cities.id`参照） |
| `created_at` | TIMESTAMPTZ | 登録日時 |

#### 8-6-2. 制約・運用

- 主キー：`id`
- 外部キー：`sales_area_id` → `sales_areas.id`
- 外部キー：`city_id` → `cities.id`
- `sales_area_id` と `city_id` の組み合わせは一意とする。
- 同じ市町村・地区を複数の営業エリアに重複登録しない。
- 営業エリアへの割り当て済み市町村・地区は、ほかのエリアの選択候補から除外する。

### 8-7. 営業所連絡事項 office_notices

#### 8-7-1. カラム構成

| カラム名 | PostgreSQL型 | 内容 |
|---|---|---|
| `id` | BIGINT IDENTITY | 連絡事項ID・主キー |
| `office` | VARCHAR(100) | 営業所名・対象範囲 |
| `text` | TEXT | 連絡事項の内容 |
| `created_at` | TIMESTAMPTZ | 登録日時 |

#### 8-7-2. 運用

営業所名は `office` に文字列として保存する。

現行データで確認できた値：

- `00 本社`
- `01 熊本営業所`
- `02 宮崎営業所`
- `03 鹿児島営業所`
- `04 営業全体`

営業所マスターや `office_id` は設けない。

### 8-8. 社員情報 employee_directory

#### 8-8-1. 役割

- 社員情報を共通名簿として管理する。
- 社員選択に使用する情報を管理する。
- 社員選択用の情報は、CRM利用アカウントの有無にかかわらず参照できるようにする。
- CRM利用者情報およびログインアカウント情報とは分けて管理する。

#### 8-8-2. カラム構成

社員情報の共通名簿として独立したテーブルを設ける。

具体的なカラム構成は、社員管理画面および現行社員データとの照合に基づいて確定する。

※ CRM利用者情報やFirebase Authenticationの情報を、このテーブルに重複して保持しない。

### 8-9. CRMユーザー users

#### 8-9-1. 役割

- CRMを利用する社員の情報を管理する。
- 社員共通名簿 `employee_directory` とCRM利用者を紐付ける。
- ログイン認証情報およびシステム権限は `user_accounts` で管理する。

#### 8-9-2. カラム構成

| カラム名 | PostgreSQL型 | 内容 |
|---|---|---|
| `id` | BIGINT IDENTITY | CRMユーザーID・主キー |
| `employee_directory_id` | BIGINT | 社員ID（`employee_directory.id`参照） |
| `created_at` | TIMESTAMPTZ | 登録日時 |
| `created_by` | BIGINT | 登録者ID（`users.id`参照） |
| `updated_at` | TIMESTAMPTZ | 更新日時 |
| `updated_by` | BIGINT | 更新者ID（`users.id`参照） |
| `deleted_at` | TIMESTAMPTZ | 削除日時 |
| `deleted_by` | BIGINT | 削除実行者ID（`users.id`参照） |

#### 8-9-3. 補足

- `employee_directory_id` によって社員共通名簿とCRMユーザーを紐付ける。
- 社員情報の登録とCRM利用者登録は分けて扱う。
- Firebase Authenticationのアカウント情報は `user_accounts` で管理する。
- 所属営業所などの社員共通情報は `employee_directory` 側で管理する。
- CRMのログイン権限は `user_accounts` 側で管理する。
- 社員情報の登録とFirebase Authenticationアカウントの作成・紐付けは別の処理とする。

### 8-10. ログインアカウント user_accounts

#### 8-10-1. 役割

- Firebase AuthenticationのユーザーとCRMユーザーを紐付ける。
- ログイン用メールアドレスとシステム権限を管理する。
- 初回ログイン案内メールの送信状況を管理する。
- 初回パスワード設定および初回ログインの状況を管理する。

#### 8-10-2. カラム構成

| カラム名 | PostgreSQL型 | 内容 |
|---|---|---|
| `firebase_uid` | VARCHAR(128) | Firebase AuthenticationのUID・主キー |
| `user_id` | BIGINT | CRMユーザーID（`users.id`参照） |
| `email` | VARCHAR(320) | ログイン用メールアドレス |
| `role` | VARCHAR(20) | システム権限（admin / user） |
| `mobile` | VARCHAR(50) | 携帯電話番号 |
| `initial_email_sent_at` | TIMESTAMPTZ | 初回ログイン案内メール送信日時 |
| `initial_email_sent_by` | BIGINT | メール送信者ID（`users.id`参照） |
| `initial_email_send_count` | INTEGER | 初回ログイン案内メール送信回数 |
| `password_set_at` | TIMESTAMPTZ | 初回パスワード設定日時 |
| `first_login_at` | TIMESTAMPTZ | 初回ログイン日時 |
| `created_at` | TIMESTAMPTZ | アカウント登録日時 |

#### 8-10-3. 補足

- `firebase_uid` を主キーとして使用する。
- `user_id` は `users.id` を参照する。
- パスワードはFirebase Authenticationで管理し、PostgreSQLには保存しない。
- 社員情報の登録とFirebase Authenticationのアカウント作成・紐付けは別の処理とする。
- 初回ログイン案内メールは社員情報の登録時には送信しない。
- 社員一覧画面などから管理者がメール送信操作を行った場合に、初回ログイン案内メールを送信する。
- 初回ログイン案内メールは、パスワード未設定の場合に再送信できる。
- `password_set_at` は本人が初回パスワードを設定した日時を記録する。
- `first_login_at` は初回ログインが完了した日時を記録する。
- 権限は `admin`（管理者）または `user`（一般）のいずれかとする。

### 8-11. ログイン履歴 user_login_history

#### 8-11-1. 役割

- 担当者のログイン日時を記録する。
- ログイン状況の確認やトラブル調査に使用する。

#### 8-11-2. カラム構成

| カラム名 | PostgreSQL型 | 内容 |
|---|---|---|
| `id` | BIGINT IDENTITY | ログイン履歴ID・主キー |
| `user_id` | BIGINT | CRMユーザーID（`users.id`参照） |
| `user_name` | VARCHAR(255) | ログインした担当者名 |
| `login_at` | TIMESTAMPTZ | ログイン日時 |

### 8-12. ログアウト履歴 user_logout_history

#### 8-12-1. 役割

- 担当者のログアウト日時を記録する。
- ログイン・ログアウトの履歴確認に使用する。

#### 8-12-2. カラム構成

| カラム名 | PostgreSQL型 | 内容 |
|---|---|---|
| `id` | BIGINT IDENTITY | ログアウト履歴ID・主キー |
| `user_id` | BIGINT | CRMユーザーID（`users.id`参照） |
| `user_name` | VARCHAR(255) | ログアウトした担当者名 |
| `logout_at` | TIMESTAMPTZ | ログアウト日時 |

#### 8-12-3. 補足

- 明示的にログアウトした場合に記録する。
- 無操作による一時停止はログアウトとして扱わない。
- 一時停止までの時間は、管理者用システム設定画面から変更できるようにする。
- 一時停止からの復帰は、マウス操作またはキーボード操作で行い、元の画面状態を維持する。

### 8-13. 担当者別設定 user_settings

#### 8-13-1. 役割

- 各担当者が使用する画面表示や操作方法などの個人設定を保存する。
- 担当者ごとに1レコードを作成し、PC用とスマートフォン用の設定を分けて保存する。
- 設定項目は現段階ですべて固定せず、画面の開発を進めながら必要に応じて追加・変更する。

#### 8-13-2. カラム構成

| カラム名 | PostgreSQL型 | 内容 |
|---|---|---|
| `id` | BIGINT IDENTITY | 設定ID・主キー |
| `user_id` | BIGINT | CRMユーザーID（`users.id`参照、一担当者につき1レコード） |
| `layout_json` | JSONB | 画面レイアウト・表示内容・操作方法などの個人設定 |
| `last_filters` | JSONB | 前回使用した検索条件 |
| `last_tabs` | JSONB | 前回開いていたタブ情報 |
| `updated_at` | TIMESTAMPTZ | 設定更新日時 |

#### 8-13-3. 設定内容

| 設定項目 | 保存する内容 |
|---|---|
| 画面レイアウト | PC・スマートフォンごとの画面表示や配置 |
| 一覧表示 | 表示する項目、並び順、列幅など |
| 検索条件 | 前回使用した検索条件 |
| タブ情報 | 前回開いていたタブ |
| クリック動作 | 会社名などをクリックしたときの動作 |
| ダッシュボード | 表示する機能、ボタン・カードなどの種類、配置、サイズ、表示順、表示・非表示 |

#### 8-13-4. 保存形式・運用ルール

1. `user_id` は一意とし、1担当者につき1レコードとする。
2. PC用とスマートフォン用の設定は、それぞれ区別して保存する。
3. JSONB形式のデータは、設定項目の追加に対応できる構造とする。
4. 設定項目の具体的なキーや構造は、各画面の開発時に決定する。
5. 設定を変更した場合は `updated_at` を更新する。
6. 設定が存在しない場合は、システムの標準設定を使用する。

JSONBデータの構成例：

```json
{
  "pc": {
    "dashboard": {},
    "list_display": {},
    "click_behavior": {}
  },
  "mobile": {
    "dashboard": {},
    "list_display": {},
    "click_behavior": {}
  }
}
```

`last_filters` と `last_tabs` についても、必要に応じてPC・スマートフォン別に保存できる構造とする。

### 8-14. ログインセッション user_sessions

#### 8-14-1. 役割

- 担当者が現在ログインしている端末・ブラウザとログイン状態を管理する。
- 同時ログイン数を制限し、1担当者につき最大2媒体までログインできるようにする。
- 無操作による一時停止と、操作による復帰を管理する。
- ログイン中の端末を管理者が確認できるようにする。

#### 8-14-2. カラム構成

現在、現行データに `user_sessions` テーブルは存在しない。以下は今後の設計検討項目であり、カラム構成は未確定とする。

#### 8-14-3. ログイン・一時停止の管理

- 1担当者につき、同時に保持できるセッションは最大2件とする。
- ログイン時に現在のセッション数を確認し、2件に達している場合はログインを制限して警告を表示する。
- 操作がない状態が管理者設定の時間を超えた場合、セッションを一時停止状態に変更する。
- 一時停止中のセッションもログイン枠として数える。
- 一時停止中にマウスまたはキーボード操作があった場合、セッションを復帰させる。
- 復帰時はブラウザ側で保持している画面状態を復元する。
- 明示的にログアウトした場合は、該当するセッション情報を削除する。ログアウト日時は `user_logout_history` に記録する。

#### 8-14-4. 保存・運用ルール

1. 1回のログインにつき1件のセッション情報を作成する。
2. 同じ担当者が別の端末・ブラウザからログインした場合は、別のセッションとして管理する。
3. 最終操作日時は、操作に応じて更新する。
4. 一時停止までの時間は、管理者用システム設定画面から変更できるようにする。
5. セッション数の確認と新規セッションの登録は、同時ログイン上限を超えないように処理する。
6. セッション情報は現在のログイン状態を管理するために使用し、ログイン・ログアウトの履歴はそれぞれ専用の履歴テーブルに保存する。

### 8-15. 保存検索条件 saved_searches

#### 8-15-1. 役割

- 担当者が必要な検索条件を名前を付けて保存し、後から再利用できるようにする。
- 保存検索条件は担当者個人のものとし、他の担当者とは共有しない。
- PC・スマートフォンの両方から同じ保存検索条件を利用できる。
- 検索条件を絞り込むたびの自動保存は行わず、保存ボタンを押した場合のみ保存する。

#### 8-15-2. カラム構成

現在、現行データに `saved_searches` テーブルは存在しない。以下は今後の設計検討項目であり、カラム構成は未確定とする。

#### 8-15-3. 保存・利用方法

- 検索条件の保存ボタンを押した場合のみ保存する。
- 保存時に担当者が検索条件の名前を設定する。
- 保存した検索条件は、PC・スマートフォンのどちらからでも呼び出して利用できる。
- 保存済みの検索条件は、必要に応じて名前の変更や内容の更新ができる。
- 保存していない検索条件は、保存検索条件として登録しない。

#### 8-15-4. 管理方法

- 保存検索条件は担当者ごとに管理し、本人のみが利用・変更できる。
- 保存検索条件の一覧から、名前の変更や削除を行える。
- 削除は論理削除とし、通常の一覧には削除済みデータを表示しない。

### 8-16. 訪問計画 visit_plans

#### 8-16-1. 役割

- 担当者が訪問対象の会社をまとめ、訪問計画として保存する。
- 保存した訪問計画は、PC・スマートフォンの両方から利用できる。
- 同じ訪問計画を毎週・毎月など繰り返し利用できるようにする。
- 訪問終了後も訪問計画を残し、後から確認・再利用できるようにする。

#### 8-16-2. カラム構成

現在、現行データに `visit_plans` テーブルは存在しない。以下は今後の設計検討項目であり、カラム構成は未確定とする。

#### 8-16-3. 保存・利用方法

- 訪問計画の保存ボタンを押した場合に保存する。
- 保存時に担当者が訪問計画の名前を設定する。
- 訪問対象会社は、既に `companies` に登録されている会社から選択する。
- 未登録会社を訪問対象にする場合は、通常の未登録会社登録機能で登録した後、訪問計画に追加する。
- 訪問対象会社の一覧を保存し、訪問順序やルート情報は保存しない。
- 保存した訪問計画は、PC・スマートフォンのどちらからでも呼び出して利用できる。
- 訪問計画は訪問終了後も削除せず、過去の計画として確認・再利用できる。
- 訪問日や訪問状態の管理項目は設けない。

#### 8-16-4. 管理方法

- 訪問計画は担当者ごとに管理し、本人のみが利用・変更できる。
- 訪問計画の一覧から、名前の変更や削除を行える。
- 削除は論理削除とし、通常の一覧には削除済みデータを表示しない。

#### 8-16-5. Googleマップ・Googleカレンダーとの利用

- 訪問順序やルートの作成・保存はGoogleマップ側で行い、CRMには保存しない。
- CRMの訪問計画には訪問対象会社の一覧のみを保存する。
- 必要に応じてGoogleカレンダーの予定作成画面を開き、訪問日・開始時刻・終了時刻・予定内容を入力できるようにする。
- Googleカレンダーへの予定登録はGoogleカレンダー側で行い、CRMとのAPI連携や予定の同期は行わない。

## 9. 訪問・作業・納品・引き上げ履歴 visit_history

### 9-1. テーブル概要

- 会社ごとの営業活動および顧客対応の履歴を記録する。
- 営業活動と顧客対応を同じテーブルで管理し、`history_type` によって区分する。
- 一覧画面では営業・顧客を区別して表示する。

### 9-2. カラム構成

| カラム名 | PostgreSQL型 | 内容 |
|---|---|---|
| `id` | BIGINT IDENTITY | 履歴ID・主キー |
| `company_id` | BIGINT | 会社ID（`companies.id`参照） |
| `history_type` | VARCHAR(20) | 履歴区分（sales：営業／customer：顧客） |
| `date` | TIMESTAMPTZ | 発生日 |
| `category` | VARCHAR(255) | 履歴の種類（訪問・TEL・作業・納品・引き上げ・保守など） |
| `inquiry` | TEXT | 概要・きっかけ。自由入力 |
| `content` | TEXT | 履歴の詳細内容 |
| `user_id` | BIGINT | 登録担当者ID（`users.id`参照、未紐付けの場合はNULL相当の未設定値） |
| `user_name` | VARCHAR(255) | 対応者名。社員・社外担当者のどちらも保存する |
| `created_at` | TIMESTAMPTZ | 履歴登録日時 |
| `updated_at` | TIMESTAMPTZ | 最終更新日時 |
| `updated_by` | BIGINT | 最終更新者ID（`users.id`参照） |
| `deleted_at` | TIMESTAMPTZ | 削除日時 |
| `deleted_by` | BIGINT | 削除実行者ID（`users.id`参照） |

### 9-3. 主キー・外部キー

- 主キー：`id`
- 外部キー：`company_id` → `companies.id`
- 外部キー：`user_id` → `users.id`
- 外部キー：`updated_by` → `users.id`
- 外部キー：`deleted_by` → `users.id`

### 9-4. 入力・表示仕様

**history_type（履歴区分）**

- `sales`：営業活動
- `customer`：顧客対応
- 一覧画面では営業・顧客を区別して表示する。

**category（履歴の種類）**

- 過去に登録された履歴から候補を表示する。
- 候補にない場合は新しい名称を入力できる。
- 固定マスターは作成しない。

**inquiry（概要・きっかけ）**

- 自由入力とする。
- 営業・顧客の両方で使用できる。
- 必須入力にはしない。未入力の場合はNULLとする。
- 入力例：紹介、ネットワークが繋がらない、社内LANで印刷できない、インターネットに接続できない。

**content（詳細内容）**

- キーボード入力および音声入力に対応する。
- 音声入力は音声認識で文字に変換して保存する。
- 詳細な対応内容や作業内容を記録する。

**user_id（担当者）**

- 登録担当者のIDを保存する。
- 登録担当者が `users` に紐付いていない場合は未設定とする。
- `user_name` には対応者名を常に保存する。
- 一覧画面では、必要に応じて `employee_directory` の略称情報を取得して表示する。

### 9-5. 検索仕様

| 検索対象 | 検索方法 |
|---|---|
| `inquiry` | 文字列による部分一致検索 |
| `content` | 文字列による部分一致検索 |

入力したキーワードを含む履歴を検索できるようにする。

### 9-6. 登録・更新・削除仕様

- `created_at`：履歴の登録日時を保存する。
- `deleted_at`：論理削除日時を保存する。
- 削除時はレコードを物理削除せず、`deleted_at` に削除日時を記録する。
- 通常の一覧には論理削除済みの履歴を表示しない。

## 10. company_vpn（拠点間VPN接続情報）

### 10-1. テーブル概要

- 会社ごとの拠点間VPN接続情報を管理するテーブル。
- 既存MySQLの FSIPCheck.FSDDNS と連携し、親機のグローバルIPアドレスを管理する。既存の常駐ソフトおよび子機側プログラムとの互換性を維持する。

### 10-2. カラム定義

| カラム名 | データ型 | 内容 |
| --- | --- | --- |
| id | int IDENTITY(1,1) | VPN情報ID（主キー） |
| company_id | int | 会社ID（companies.id FK、UNIQUE） |
| cd | nvarchar(12) | 旧システムのT_Kokyaku.webupdateの値。ハイフンなしの電話番号 |
| password | nvarchar(12) |	VPN接続用パスワード |
| ip_address | varchar(45) | 親機のグローバルIPアドレス |
| make_time | date | 現在のIP情報の更新日 |
| old_make_time | date | 前回のIP情報の更新日 |

### 10-3. 運用ルール

- 1社につきVPN接続情報は1件とする。
- company_id は一意とする。
- cd は文字列として保存し、先頭の 0 を保持する。
- cd はハイフンなしで保存する。
- Name は companies.name から取得するため、重複保存しない。
- 親機のグローバルIPアドレスが変更された場合、既存の常駐ソフトから更新できるようにする。
- 子機側プログラムがIPアドレスを取得できるよう、既存MySQLとの連携を維持する。

※ 既存MySQLとの同期方式やパスワードの取り扱いは、06プログラム/API仕様書で具体化します。

## 11. 削除・履歴管理の基本方針

- 通常の削除は論理削除とする。
- 営業先・顧客情報の削除は管理者のみ可能。
- 会社情報を削除した場合、紐づく訪問履歴なども論理削除扱いとする。
- 取引がなくなった会社は、削除せず「閉鎖」状態で保持する。
- 内容が何もないデータだけ物理削除可能とする。
- 削除済みデータは管理者が定期的に確認し、不要なものを物理削除する。

## 12. 旧データからの移行

- 旧システムから移行する際は、旧IDと新IDの対応を管理する必要がある。
- 旧システムの項目については、意味や利用状況を確認してから移行対象を決定する。
- 別で作成の **名寄せアプリ** を活用する。

### 12-1. 旧項目の確認状況

| 旧項目 | 内容・用途 |	状態 |
| --- | --- | --- |
| Map |	住所をGoogleマップに渡して表示する機能 | 新システムでは住所からGoogleマップを開く方針 |
| remote | 意味・利用状況不明 | 保留 |
| webupdate | CD送付またはWebアップデートの区別に関係する情報 | 詳細確認 |
| layout | 配置図 | **files** で管理する方向 |
| URL| 顧客ホームページURL | **companies** への追加を検討中 |
| VirusSoft | ウイルス対策ソフト名 |  **company_deliveries** で扱う方向 |
| Internet | インターネット環境の有無 |	必要性を確認中 |
| Hoshou | 保証情報 | 確認中 |
| calendar_area | 営業側の **Search_Area** と同じ扱い |	営業エリア管理に統合する方向 |
| calendar_suryo | 社名入りカレンダーの配布枚数 | 最新年度の枚数を管理する方向 |
| touroku_date | 旧システムに顧客情報を登録した日 |	移行するか保留 |
| Hoshu | 保守に関する旧項目 | 利用状況確認中 |
| Hoshu_Kingaku | 保守金額に関する旧項目 | 利用状況確認中 |

### 12-2. カレンダー配布枚数

- 旧 **calendar_suryo** は、毎年配布する社名入りカレンダーの枚数を管理する項目。
- 過去の年度別履歴は必要なく、最新年度の枚数だけを管理する方向とする。
- 新カラム名候補：**calendar_quantity**

## 13. 未確定・今後の確認事項

1.	会社レコードの単位	確認済み
2.	販売元マスターと会社情報の関連	一部未確定
3.	営業状況の選択肢	確認済み
4.	会社の初回納品日の意味	確認済み
5.	住所・拠点備考の扱い	確認済み
6.	旧システムの項目の意味と移行	一部保留
7.	旧保守項目の利用状況	保留
8.	納品物・保守契約の詳細な構成	確認継続中
9.	旧IDと新IDの対応・移行管理	未確認
10.	訪問履歴の画面表示・印刷帳票	未確認


## 14. ER図

```mermaid
erDiagram
    companies {
        int id PK
    }
    company_legacy_data {
        int id PK
        int company_id FK
    }
    company_contacts {
        int id PK
        int company_id FK
    }
    files {
        int id PK
        int company_id FK
    }
    company_deliveries {
        int id PK
        int company_id FK
        int software_id FK
    }
    delivery_categories {
        int id PK
    }
    software {
        int id PK
    }
    dealer_master {
        int id PK
    }
    prefectures {
        string code PK
    }
    cities {
        int id PK
        int parent_id FK
        string prefecture_code FK
        int sales_area_id FK
        int user_id FK
    }
    sales_areas {
        int id PK
        string prefecture_code FK
    }
    office_notices {
        int id PK
        int office_id FK
    }
    users {
        int id PK
        int branch_id FK
    }
    user_login_history {
        int id PK
        int user_id FK
    }
    user_logout_history {
        int id PK
        int user_id FK
    }
    user_settings {
        int id PK
        int user_id FK
    }
    visit_history {
        int id PK
        int company_id FK
        int user_id FK
        int updated_by FK
        int deleted_by FK
    }
    company_vpn {
        int id PK
        int company_id FK
    }

    companies ||--o{ company_legacy_data : "旧データ"
    companies ||--o{ company_contacts : "担当者"
    companies ||--o{ files : "ファイル"
    companies ||--o{ company_deliveries : "納品・契約"
    companies ||--o{ visit_history : "訪問・対応履歴"
    companies ||--o| company_vpn : "VPN情報"

    software ||--o{ company_deliveries : "ソフトウェア"
    delivery_categories ||--o{ company_deliveries : "分類"

    prefectures ||--o{ companies : "都道府県"
    prefectures ||--o{ cities : "市区町村"
    prefectures ||--o{ sales_areas : "営業エリア"

    cities ||--o{ cities : "親子関係"
    cities ||--o{ companies : "所在地"
    sales_areas ||--o{ cities : "標準営業エリア"
    sales_areas ||--o{ companies : "適用営業エリア"

    dealer_master ||--o{ companies : "販売元"
    dealer_master ||--o{ users : "所属営業所"
    dealer_master o|--o{ office_notices : "営業所向け連絡"

    users ||--o{ cities : "担当エリア"
    users ||--o{ user_login_history : "ログイン履歴"
    users ||--o{ user_logout_history : "ログアウト履歴"
    users ||--o| user_settings : "個人設定"
    users ||--o{ visit_history : "訪問担当"
    users |o--o{ visit_history : "更新者"
    users |o--o{ visit_history : "削除者"
```

補足：

- `users` と `software` は、全カラムを表示しない簡略表示です。
- `companies.pref_code` は `prefectures.code`、`companies.city_code` は `cities.id` を参照します。
- `companies.dealer_id` はNULLを許可します。
- `users.branch_id` は `dealer_master.id` を参照します。
- `cities.user_id` は担当者として `users.id` を参照します。
- `sales_areas` には担当者IDを持たせず、担当者は `cities` 側で管理します。
- `user_settings` はユーザーごとに1件とします。`user_id` にUNIQUE制約を設定します。
- `company_vpn` は会社ごとに最大1件とし、`company_id` にUNIQUE制約を設定します。
- `company_deliveries` は会社ごとに複数の納品物を登録できます。
- `delivery_categories` の各 `show_` カラムは、入力項目の表示設定です。
- `files.filepath` にはCloudflare R2の保存キーを記録します。
- `company_vpn.cd` は既存システムの識別番号で、会社の代表電話番号とは別の項目です。
- FSUPDATEのバージョン管理・PC管理テーブルは、利用者確認まで追加保留です。

## 15. 旧データ項目の移行方針

### 15-1. 営業側 Kokyak

| 旧項目 | 内容・移行方針 |	新テーブル | 新カラム |
| --- | --- | --- | --- |
| CD | 旧主キー。新IDとの対応を管理する | companies | idとの対応を別途管理 |
| Ninshou | 認証工場 | companies | ninshouk koujou |
| Shatai | その他団体 | companies | group_name |
| Shitei | 指定工場 | companies | shitei_koujou |
| Shinkoukai | 整備振興会 | companies | shinkoukai |
| Kokyaku_Name | 会社名 | companies | name |
| Denwachou | 電話帳検索補助 | companies | denwachou |
| Ken | 都道府県コード | companies | pref_code |
| Daihyou | 代表者名 | companies | rep_name |
| Yuubin | 郵便番号 | companies | postal_code |
| Address1・Address2 | 新住所構成に分割して移行 | companies | pref_code・city_code・address_area・address_number・building |
| Tel | 会社の代表電話番号 | companies | tel |
| Keitai | 顧客側担当者の携帯電話番号 | company_contacts | mobile |
| Fax | FAX番号 | companies | fax |
| Comment | 営業側備考 | companies | sales_note |
| Rank | 会社見込みランク | companies | rank |
| Soft | 整備ソフト | company_deliveries | software_id |
| B_Soft | 鈑金ソフト | company_deliveries | software_id |
| Chiku | 市町村内の地区 | cities | id |
| Keiyaku_Date | ソフトごとの契約開始日 | company_deliveries | start_date |
| Keiyaku_Nen | ソフトごとの契約年数 | company_deliveries | years |
| Keiyaku_End | ソフトごとの契約終了日 | company_deliveries | end_date |
| Search_Area | 営業エリア | sales_areas | id |
| Rireki | 旧印刷用訪問履歴領域	| ― | 新システムにはそのまま引き継がない |

補足

- **Soft・B_Soft：company_deliveries** にそれぞれ整備ソフト用・鈑金ソフト用の分類IDを指定して登録します。ソフト名そのものではなく、**software.id** を参照します。
- **Keiyaku_Date・Keiyaku_Nen・Keiyaku_End：** 整備ソフトと鈑金ソフトそれぞれの納品レコードに移行します。
- **Chiku：** 新システムでは地区も **cities** のレコードとして管理し、会社情報から **cities.id** を参照します。
- **Search_Area：** 営業エリアは **sales_areas.id** で管理します。会社から営業エリアを直接参照するのではなく、住所の市町村・地区から判定する方針です。
- **CD：** 旧CDと新しい **companies.id** の対応関係は、データ移行時に必要です。対応表の具体的な管理方法は別途決定します。

※ **Ninshou** の移行先カラム名は、現在の会社情報テーブルの **ninshou_koujou** を想定しています。上の表では表記を短くするための変更は行わず、正式なカラム名に統一してください。

### 15-2. 顧客側 T_Kokyaku

| 旧項目 | 内容・移行方針 | 新テーブル | 新カラム |
| --- | --- | --- | --- |
| Kokyaku_ID | 旧主キー。新IDとの対応を管理する | companies | idとの対応を別途管理 |
| Name | 現在の会社名 | companies |	name |
| Name2 | 旧会社名。新システムでは移行しない | ― | ― |
| Kana | 会社名フリガナ | companies | kana |
| Yubin | 郵便番号 | companies | postal_code |
| Jusho1・Jusho2 | 新住所構成に分割して移行 | companies | pref_code・city_code・address_area・address_number・building |
| Tel | 会社の代表電話番号 | companies | tel |
| Fax | FAX番号 | companies | fax |
| Daihyou | 代表者名 | companies | rep_name |
| PC_Tanto | PC・ソフト関連担当者 | company_contacts | name・role |
| Kounyu_YMD | 顧客管理への初回登録日。納品日との扱いを要確認 | companies | delivery_date（要確認） |
| Kounyu_YMD2 | 契約開始日。ソフトごとに移行 | company_deliveries | start_date |
| Kounyu_YMD3 | 契約終了日。ソフトごとに移行 | company_deliveries | end_date |
| Hoshu | 旧保守契約有無。現行画面で未使用の可能性あり | company_deliveries | has_maintenance（要確認） |
| Hoshu_Kingaku | 旧保守金額。現行画面で未使用の可能性あり | company_deliveries | amount（要確認） |
| Soft | 導入ソフト。旧テキストを確認して整理 | company_deliveries | software_id |
| PC | ソフトが入っているPC。納品品・顧客所有品の両方 | company_deliveries | item_name・ownership |
| Printer | 使用中のプリンター。納品品・顧客所有品の両方 | company_deliveries | item_name・ownership |
| Hardware | 周辺機器など。ソフト情報も混在するため整理して移行 | company_deliveries | item_name・maker・model_number・serial_number・ownership |
| Hanbaiten | 販売店・弊社営業所 | companies | dealer_id |
| Bikou | 顧客側備考 | companies | customer_note |
| Map | 住所をGoogleマップに渡す機能 | ― | 移行しない |
| remote | 用途・移行要否を要確認 | company_legacy_data | remote |
| webupdate | 用途・移行要否を要確認 | company_legacy_data | webupdate |
| layout | 配置図 | files | ファイルとして管理 |
| URL | 顧客ホームページURL | companies | url |
| VirusSoft | ウイルス対策ソフト名 | company_deliveries | 商品・納品物として管理する方向 |
| Internet | インターネット環境 | company_legacy_data | internet |
| Hoshou | 保証情報の内容を要確認 | company_deliveries | start_date・years・end_date（要確認） |
| calendar_area | 旧カレンダーエリア | company_legacy_data | calendar_area |
| calendar_suryo | 社名入りカレンダー配布枚数 | companies | calendar_quantity |
| touroku_date | 登録日。用途を要確認 | companies | created_at（要確認） |

補足
- **PC_Tanto：** 担当者名は **company_contacts.name** 、担当者区分は **company_contacts.role** に整理します。電話番号やメールアドレスなど、旧データに存在する情報は確認して移行します。
- **PC・Printer・Hardware：** 弊社納品品は **ownership** を「弊社納品」、顧客が所有するものは「顧客所有」として区別します。
- **Hanbaiten：** 販売元マスタ **dealer_master** のIDを **companies.dealer_id** に設定します。
- **Kounyu_YMD：companies.delivery_date** は「弊社商品を初めて納品した日」という定義なので、旧登録日が同じ意味か確認が必要です。
- **Kounyu_YMD2・Kounyu_YMD3：** 契約情報は整備ソフト・鈑金ソフトなど、それぞれの **company_deliveries** レコードに移行します。
- 要確認項目：用途やデータの実態を確認するまでは、移行対象として確定しません。

### 15-3. 営業履歴 Houmon

| 旧カラム | 内容 | 新テーブル | 新カラム・扱い |
| --- | --- | --- | --- |
| Kokyak_CD | 顧客コード | visit_history | company_id |
| CD | 旧履歴CD | ― | 移行不要 |
| Houmon_Date | 訪問日 | visit_history | date |
| Naiyou | 営業履歴の内容 | visit_history | content |
| Tanto | 担当者名 | visit_history | user_idに変換 |
| Tanto_CD | 担当者コード用（実際は未使用） | ― | 移行不要 |

### 15-4. 顧客訪問履歴 T_Houmon

| 旧カラム | 内容 | 新テーブル | 新カラム・扱い |
| --- | --- | --- | --- |
| Houmon_ID | 旧履歴ID | ― | 移行不要 |
| Kokyaku_ID | 顧客ID | visit_history | company_id |
| Houmon_YMD | 訪問日時 | visit_history | date |
| Bunrui | 分類 | visit_history | category |
| Naiyou | 対応内容 | visit_history | content |
| Tanto | 担当者名 | visit_history | user_idに変換 |
| Sagyo_HMS | 作業時間  | ― | 移行不要 |
| Idou_HMS | 移動時間  | ― | 移行不要 |
| Kingaku | 金額 | ― | 移行不要 |
| Seikyu | 請求情報 | ― | 移行不要 |

### 15-5. 新システムでの管理

| 項目 | 設定 |
| --- | --- |
| 移行先テーブル | visit_history |
| 営業履歴 | history_type = 'sales' |
| 顧客訪問・対応履歴 | history_type = 'customer' |
| 担当者 | 旧Tantoをusersと照合し、user_idに変換 |

## 16 連絡事項の移行仕様

営業所別連絡事項と全体連絡事項は、新システムの `office_notices` テーブルに統合します。

### 16-1. 営業所別連絡事項 T_Memo

| 旧カラム | 内容 | 新テーブル | 新カラム・扱い |
| --- | --- | --- | --- |
| memoID | 営業所識別ID | office_notices | office_idに変換 |
| Memo | 営業所への連絡事項 | office_notices | text |

営業所の対応関係

| 旧memoID | 営業所 | 新office_id |
| --- | --- | --- |
| 1 | 熊本営業所 | dealer_master.id（熊本営業所） |
| 2 | 宮崎営業所 | dealer_master.id（宮崎営業所） |
| 3 | 鹿児島営業所 | dealer_master.id（鹿児島営業所） |

### 16-2. 全体連絡事項 Memo

| 旧カラム | 内容 | 新テーブル | 新カラム・扱い |
| --- | --- | --- | --- |
| CD | 旧連絡事項ID | ― | 移行不要 |
| Text | 全営業所への連絡事項 | office_notices | text             |
| ― | 全体向けの指定 | office_notices | office_id = NULL |

### 16-3. 新システムでの管理方法

| office_notices.office_id | 用途 |
| --- | --- |
| NULL | 全営業所向けの連絡事項 |
| dealer_master.id | 指定営業所向けの連絡事項 |

### 16-4. office_notices テーブル仕様への反映

| カラム | 型 | 内容 |
| --- | --- | --- |
| id | int IDENTITY(1,1) | 連絡事項ID（PK） |
| office_id | int NULL | 営業所ID（FK → dealer_master.id）。NULLの場合は全体向け |
| text | nvarchar(max) | 連絡事項本文 |
| created_at | datetime2 | 登録日時 |

注意点： `office_id` は NULL を許可し、外部キー制約は NULL 以外の値に適用します。

これで、営業所別と全体向けの連絡事項を1つのテーブルで管理できます。

---

# 17. 設計上の注意

- 本書は現時点の検討内容を記録するものであり、最終的なDB定義ではない。
- 既存データの意味を確認せずに、項目を削除・統合しない。
- 移行時に自由記入テキストの情報を失わない。
- 会社情報と営業情報・顧客情報を適切に分離する。
- 管理者だけが変更できるマスター情報について、権限を実装する。
- 実際の **CREATE TABLE** 文は、項目・関連・制約が確定してから作成する。

