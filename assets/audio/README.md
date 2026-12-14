# 小瑪莉原音效

音源取自使用者提供的「小瑪莉BAR台.rar」，並非本專案原創錄音。

- `source/Run.mp3`：跑燈（裁成 2／3／5 秒）。
- `source/Bingo.mp3`：開獎揭曉（1.8 秒原音播放一次）。
- `source/Bingo2.mp3`：BINGO 慶祝（4.8 秒）。
- 試聽：2 秒跑燈接 1.8 秒單次揭曉，共 3.8 秒。

保留原本音高與播放速度，移除開頭空白、調整音量並做短淡入淡出。輸出為 44.1 kHz 單聲道 16-bit PCM WAV，網頁與 EXE 共用。

重製：安裝 FFmpeg 後執行 `python scripts/import-retro-audio.py`。來源 SHA256、裁切及輸出紀錄見 `sources.json`。
