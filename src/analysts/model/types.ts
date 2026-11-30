/*
 * 「Benjamin Cowen 方法模型」的檔案格式（public/analysts/benjamin-cowen-model.json）。
 *
 * 四層：
 *   1. rules       方法庫：從影片萃取的分析工具和判斷規則（不是他的結論）
 *   2. snapshots   推論快照：用方法庫推出的可驗證預測，每份有版本號，寫好之後不可以改（有測試鎖住）
 *   3. comparisons 新影片對照：他的新觀點和我們的快照一不一致、歧異屬於哪一類
 *   4. changelog   修正紀錄：每次改方法庫、重新推論、記錄他的看法改變，都寫一條，不刪舊的
 *
 * 「他說的和我們推的一不一致」和「市場實際走勢」分開評：實際走勢由程式用收盤資料判斷（不寫在檔案裡）。
 */
import type { CallAsset } from '../types';

export type RuleStatus = 'active' | 'unverified' | 'superseded';

export const RULE_STATUS_LABELS: Record<RuleStatus, string> = {
  active: '使用中',
  unverified: '待驗證',
  superseded: '已被取代',
};

/** 出現在幾支影片以上才算「使用中」，少於這個數字先標「待驗證」（2026/11/30 影片從 13 支補到 70 支後，從 3 支提高到 5 支） */
export const MIN_OCCURRENCES = 5;

export interface RuleSource {
  videoId: string;
  /** 影片上傳日（UTC 日期，和 benjamin-cowen.json 的 published 一致） */
  date: string;
  /** 他在這支影片裡怎麼用這條規則（我們的中文摘要） */
  note: string;
  /** read：讀過逐字稿整理的；keyword：用關鍵字比對找到（還沒逐字整理） */
  how?: 'read' | 'keyword';
}

/** 方法庫讀過的影片（出處都要在這裡） */
export interface ModelVideo {
  videoId: string;
  /** 上傳日（UTC） */
  date: string;
  title: string;
  /** 沒有算進方法庫的原因（例如研討會大多是其他講者） */
  excluded?: string;
}

export interface ModelRule {
  id: string;
  name: string;
  /** 規則內容：他用什麼工具、怎麼判斷 */
  statement: string;
  /** 用到的指標或資料（例如 200 週均線、實現價格、FOMC、期中選舉年） */
  indicators: string[];
  /** 什麼情況下他會拿出這條規則 */
  trigger: string;
  /** 適用的標的（本站有資料的才能拿來推論） */
  assets: CallAsset[];
  sources: RuleSource[];
  status: RuleStatus;
  /** 被哪一條規則取代（status = superseded 時） */
  supersededBy?: string;
  /** 哪一天被取代、為什麼（例如他本人說這個推論錯了） */
  supersededNote?: string;
  /** 在逐字稿裡找這條規則用的關鍵字（英文正規表示式，不分大小寫） */
  keywords?: string[];
  /** 本站能不能用歷史資料驗證；能的話是 checks.ts 裡的檢查代號 */
  check?: string;
  /** 不能驗證的原因（例如本站沒有黃金的資料） */
  noCheckReason?: string;
}

export type Confidence = 'low' | 'medium' | 'high';

export const CONFIDENCE_LABELS: Record<Confidence, string> = { low: '低', medium: '中', high: '高' };

interface PredictionBase {
  id: string;
  asset: CallAsset;
  /** 白話的預測內容 */
  text: string;
  /** 依據哪幾條規則 */
  rules: string[];
  confidence: Confidence;
  /** 為什麼這樣推（數字怎麼來的） */
  basis: string;
}

/** 期限內碰到價位（看跌是最低價、看漲是最高價），判斷方式和分析師的價格預測一樣 */
export interface PricePrediction extends PredictionBase {
  kind: 'price';
  direction: 'down' | 'up';
  target: number;
  trigger?: number;
  /** touch（預設）：預測會碰到；no-touch：預測期限內不會碰到 */
  expect?: 'touch' | 'no-touch';
  /** 期限（該市場當地日期，含這一天） */
  by: string;
}

/** 從快照到 windowEnd 之間的最低點，是不是出現在 lowBy（含）以前 */
export interface LowWindowPrediction extends PredictionBase {
  kind: 'low-window';
  lowBy: string;
  windowEnd: string;
}

export type ModelPrediction = PricePrediction | LowWindowPrediction;

export interface ModelSnapshot {
  /** v1、v2…，只能新增，不可以改舊的（scripts/lib/model-snapshots.lock.json 鎖住每一份的指紋） */
  id: string;
  version: number;
  /** 建立時間（ISO）；判斷預測對錯時，從這個時間之後才開盤的 K 棒開始算 */
  createdAt: string;
  /** 推論時已經整理過的影片 */
  basedOnVideos: string[];
  /** 推論時用到的資料到哪一天 */
  dataAsOf: Partial<Record<CallAsset, string>>;
  /** 為什麼出這一版（第一版、方法庫修正、資料更新…） */
  reason: string;
  /** 這一版的整體推論（白話） */
  summary: string;
  predictions: ModelPrediction[];
}

export type Agreement = 'agree' | 'partial' | 'disagree' | 'not-mentioned';

export const AGREEMENT_LABELS: Record<Agreement, string> = {
  agree: '一致',
  partial: '部分一致',
  disagree: '不一致',
  'not-mentioned': '沒提到',
};

/** 歧異來源：a 我們萃取的規則錯了或漏了；b 他用同樣的規則，但市場資料變了；c 他本人改變了看法或方法 */
export type Divergence = 'a' | 'b' | 'c';

export const DIVERGENCE_LABELS: Record<Divergence, string> = {
  a: '(a) 我們萃取的規則錯了或漏了',
  b: '(b) 規則一樣，市場資料變了',
  c: '(c) 他本人改變了看法或方法',
};

export interface ComparisonItem {
  /** 對照快照裡的哪一個預測 */
  predictionId: string;
  /** 他在新影片裡怎麼說（中文摘要） */
  hisView: string;
  agreement: Agreement;
  divergence?: Divergence;
  /** 修正內容（不一致時要寫）；沒修正就寫為什麼 */
  fix?: string;
}

export interface ModelComparison {
  id: string;
  /** 對照的日期（台灣日期） */
  date: string;
  videoId: string;
  snapshot: string;
  items: ComparisonItem[];
  /** 這支影片用到的規則（方法庫的出現次數也要跟著加） */
  rulesUsed: string[];
  /** 這支影片出現、方法庫裡還沒有的新方法 */
  newMethods?: string[];
}

export interface ChangelogEntry {
  date: string;
  /** init：建立；a／b／c：依歧異類型修正；rule：方法庫例行更新（新影片加出處） */
  type: 'init' | 'a' | 'b' | 'c' | 'rule';
  what: string;
  why: string;
  rules?: string[];
  snapshot?: string;
}

export interface ModelFile {
  schemaVersion: 1;
  analyst: string;
  updatedAt: string;
  /** 給人看的說明：這份模型是什麼、怎麼用 */
  about: string;
  videos: ModelVideo[];
  rules: ModelRule[];
  snapshots: ModelSnapshot[];
  comparisons: ModelComparison[];
  changelog: ChangelogEntry[];
}
