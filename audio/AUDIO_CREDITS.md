# AGRI EMPIRE 音源の出典とライセンス

## 結論
全63ファイル(BGM 15曲・効果音 40種・環境音 8種)は、このプロジェクトのために **`tools/gen_audio.py` でプログラム合成した自作音源**です。
- 外部のサンプル音源・ループ素材・録音・有料素材・生成音声モデルは一切使っていません(numpy/scipyによる波形合成のみ)。
- ライセンス: **CC0 1.0(パブリックドメイン相当)**。商用利用・ゲームへの組み込み・再配布・改変が自由です。クレジット表記は不要です。
- 購入した音源はありません(有料音源の購入は行っていません)。
- 再生成: `python3 tools/gen_audio.py all`(乱数seed固定のため同じ音が再現されます)。形式は mono / 32kHz / MP3(BGM 72kbps、効果音 56kbps、環境音 48kbps)。

## BGM(15曲)
| ファイル | 場面 | 長さ(秒) |
|---|---|---|
| bgm/title.mp3 | タイトル | 53 |
| bgm/start.mp3 | ゲーム開始 | 38 |
| bgm/spring.mp3 | 春 | 40 |
| bgm/summer.mp3 | 夏 | 33 |
| bgm/autumn.mp3 | 秋 | 46 |
| bgm/winter.mp3 | 冬 | 60 |
| bgm/stock.mp3 | 株式市場 | 30 |
| bgm/bank.mp3 | 銀行・経営 | 44 |
| bgm/negotiate.mp3 | 交渉 | 37 |
| bgm/mna.mp3 | 企業買収 | 36 |
| bgm/crisis.mp3 | 災害・経営危機 | 40 |
| bgm/recover.mp3 | 経営再建 | 38 |
| bgm/final.mp3 | 最終年度 | 33 |
| bgm/win.mp3 | 優勝 | 31 |
| bgm/lose.mp3 | 敗北・終了 | 56 |

## 効果音(40種)
| ファイル | 分類 | 内容 | 長さ(秒) |
|---|---|---|---|
| sfx/plant.mp3 | 農業 | 種まき・植え付け | 0.5 |
| sfx/harvest.mp3 | 農業 | 収穫 | 0.9 |
| sfx/plow.mp3 | 農業 | 耕す | 0.6 |
| sfx/water.mp3 | 農業 | 水やり・潅水 | 0.8 |
| sfx/fertilize.mp3 | 農業 | 肥料まき | 0.65 |
| sfx/spray.mp3 | 農業 | 防除・散布 | 0.6 |
| sfx/tractor.mp3 | 農業 | トラクター | 0.9 |
| sfx/ship.mp3 | 農業 | 出荷・トラック | 0.95 |
| sfx/storage.mp3 | 農業 | 貯蔵・倉庫 | 0.7 |
| sfx/greenhouse.mp3 | 農業 | ハウス建設 | 0.93 |
| sfx/stock_buy.mp3 | 株式・経営 | 株を買う | 0.7 |
| sfx/stock_sell.mp3 | 株式・経営 | 株を売る | 0.8 |
| sfx/price_up.mp3 | 株式・経営 | 株価上昇 | 0.54 |
| sfx/price_down.mp3 | 株式・経営 | 株価下落 | 0.67 |
| sfx/loan.mp3 | 株式・経営 | 借入 | 0.7 |
| sfx/repay.mp3 | 株式・経営 | 返済 | 0.75 |
| sfx/coin.mp3 | 株式・経営 | 入金・コイン | 0.8 |
| sfx/dividend.mp3 | 株式・経営 | 配当 | 0.82 |
| sfx/bid.mp3 | 対戦・交渉 | 入札 | 0.4 |
| sfx/bid_lost.mp3 | 対戦・交渉 | 競り負け | 0.6 |
| sfx/deal_offer.mp3 | 対戦・交渉 | 取引を申し込む | 0.5 |
| sfx/deal_ok.mp3 | 対戦・交渉 | 取引成立 | 0.82 |
| sfx/deal_no.mp3 | 対戦・交渉 | 取引辞退 | 0.55 |
| sfx/chat.mp3 | 対戦・交渉 | チャット着信 | 0.4 |
| sfx/contract.mp3 | 対戦・交渉 | 契約締結 | 1.1 |
| sfx/acquire.mp3 | 対戦・交渉 | 企業買収 | 1.28 |
| sfx/season.mp3 | イベント | 季節の切り替わり | 1.8 |
| sfx/storm.mp3 | イベント | 台風・嵐 | 1.3 |
| sfx/flood.mp3 | イベント | 洪水・長雨 | 1.3 |
| sfx/drought.mp3 | イベント | 干ばつ・猛暑 | 1.3 |
| sfx/festival.mp3 | イベント | 祭り・収穫祭 | 1.4 |
| sfx/news.mp3 | イベント | ニュース | 0.6 |
| sfx/click.mp3 | 操作 | 決定・クリック | 0.06 |
| sfx/tab.mp3 | 操作 | 画面切替 | 0.2 |
| sfx/open.mp3 | 操作 | 窓を開く | 0.15 |
| sfx/close.mp3 | 操作 | 窓を閉じる | 0.13 |
| sfx/error.mp3 | 操作 | エラー・できない | 0.4 |
| sfx/goal.mp3 | 結果・達成 | 目標達成 | 1.4 |
| sfx/levelup.mp3 | 結果・達成 | レベルアップ | 1.2 |
| sfx/fanfare.mp3 | 結果・達成 | 称号・ファンファーレ | 1.7 |

## 環境音(8種)
| ファイル | 内容 | 長さ(秒) |
|---|---|---|
| amb/birds.mp3 | 小鳥(春・朝) | 21.0 |
| amb/wind.mp3 | そよ風 | 19.0 |
| amb/wind_cold.mp3 | 冬の風 | 19.0 |
| amb/rain.mp3 | 雨 | 19.0 |
| amb/storm_rain.mp3 | 豪雨 | 19.0 |
| amb/cicada.mp3 | セミ(夏) | 19.0 |
| amb/crickets.mp3 | 虫の声(秋) | 19.0 |
| amb/thunder.mp3 | 雷(単発) | 7.0 |

## 使用ツール
Python 3 / numpy / scipy(波形合成)、ffmpeg + libmp3lame(MP3変換)。いずれも音源素材は含まれません。
