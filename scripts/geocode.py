#!/usr/bin/env python3
"""通过 OpenStreetMap Nominatim 获取行程地点经纬度。

用法: python scripts/geocode.py
输出: data/places_raw.json （原始结果，含 OSM 来源信息）
说明: 遵守 Nominatim 使用政策，每秒最多 1 次请求；结果需人工抽查。
"""
import json
import pathlib
import sys
import time
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BASE = pathlib.Path(__file__).resolve().parent.parent
OUT = BASE / "data" / "places_raw.json"
OUT_CLEAN = BASE / "data" / "places.json"

QUERIES = {
    "hkg": ["香港国際空港", "Hong Kong International Airport"],
    "cts": ["新千歳空港", "New Chitose Airport"],
    "otaru_korakuen": ["おたる宏楽園", "小樽市新光5丁目", "北海道小樽市新光5-18-2"],
    "asari_station": ["朝里駅", "JR朝里駅 小樽"],
    "otaru_canal": ["小樽運河"],
    "shukutsu_observatory": ["小樽市祝津展望台", "祝津展望台 小樽"],
    "otaru_aquarium": ["おたる水族館", "小樽水族館"],
    "aotsuka_shokudo": ["青塚食堂 小樽", "小樽市祝津 青塚食堂"],
    "tenguyama_ropeway": ["天狗山ロープウェイ", "小樽天狗山"],
    "sakaimachi": ["堺町通り 小樽市", "小樽市堺町"],
    "kitaichi_glass": ["北一硝子 小樽"],
    "otaru_musicbox": ["小樽オルゴール堂"],
    "hnd": ["羽田空港", "東京国際空港"],
    "kawaguchiko": ["河口湖"],
    "haostay": ["HAOSTAY 河口湖", "山梨県富士河口湖町河口2793"],
    "oishi_park": ["大石公園 富士河口湖町"],
    "music_forest": ["河口湖音楽と森の美術館", "山梨県富士河口湖町河口3077-20"],
    "ropeway": ["河口湖天上山公園", "カチカチ山ロープウェイ"],
    "shinjuku_station": ["新宿駅"],
    "hotel_sunroute_shinjuku": ["Hotel Sunroute Plaza Shinjuku", "東京都渋谷区代々木2-3-1"],
    "meiji_jingu": ["明治神宮"],
    "shibuya_crossing": ["渋谷スクランブル交差点"],
    "shinjuku_gyoen": ["新宿御苑"],
    "sensoji": ["浅草寺"],
    "ueno_park": ["上野恩賜公園"],
    "akihabara": ["秋葉原"],
    "tsukiji": ["築地場外市場"],
    "ginza": ["銀座 東京都中央区"],
    "disneyland": ["東京ディズニーランド"],
    "disneysea": ["東京ディズニーシー"],
    "nrt": ["成田国際空港"],
    "hotel_ginnan": ["ホテル銀杏 築地", "東京都中央区築地2-15-4"],
    "ofuna_station": ["大船駅", "JR大船駅 鎌倉"],
    "kamakura_station": ["鎌倉駅", "江ノ電鎌倉駅"],
    "shichirigahama_station": ["七里ヶ浜駅", "江ノ電七里ヶ浜駅"],
    "shichirigahama_beach": ["七里ヶ浜海岸", "七里ガ浜 海岸 鎌倉"],
    "sasuke_inari": ["佐助稲荷神社", "鎌倉市佐助 佐助稲荷"],
    "hokokuji": ["報国寺 鎌倉", "鎌倉市浄明寺2-7-4"],
    "sugimoto_dera": ["杉本寺 鎌倉", "鎌倉市二階堂903"],
    "roppongi_observatory": ["東京シティビュー 六本木ヒルズ", "六本木ヒルズ森タワー 52階"],
}

# Nominatim 查不到时的兜底坐标（人工核对，标注 manual）
MANUAL = {
    "otaru_korakuen": {"lat": 43.198500, "lon": 141.001500, "note": "小樽市新光5丁目，运河西侧，人工估算"},
    "asari_station": {"lat": 43.176800, "lon": 140.946500, "note": "JR 函館本線 朝里駅，人工核对坐标，待地图复核"},
    "shukutsu_observatory": {"lat": 43.238900, "lon": 141.014200, "note": "小樽市祝津展望台，人工估算，待核对"},
    "otaru_aquarium": {"lat": 43.236300, "lon": 141.016700, "note": "小樽市祝津3丁目 おたる水族館，人工估算，待核对"},
    "aotsuka_shokudo": {"lat": 43.236800, "lon": 141.019500, "note": "小樽市祝津 青塚食堂，人工估算，待核对"},
    "tenguyama_ropeway": {"lat": 43.187900, "lon": 140.993200, "note": "小樽市最上 天狗山ロープウェイ，人工估算，待核对"},
    "music_forest": {"lat": 35.517700, "lon": 138.766500, "note": "河口湖畔河口3077-20，人工估算"},
    "hotel_ginnan": {"lat": 35.668100, "lon": 139.772300, "note": "築地2-15-4，筑地站步行2分钟，人工估算"},
    "hotel_sunroute_shinjuku": {"lat": 35.687500, "lon": 139.700400, "note": "渋谷区代々木2-3-1，新宿站南口步行约 3–5 分钟，人工估算"},
    "ofuna_station": {"lat": 35.353400, "lon": 139.538400, "note": "JR 大船駅，人工估算，待地图复核"},
    "kamakura_station": {"lat": 35.319100, "lon": 139.550300, "note": "JR/江ノ電 鎌倉駅，人工估算，待地图复核"},
    "shichirigahama_station": {"lat": 35.306600, "lon": 139.510400, "note": "江ノ電 七里ヶ浜駅，人工估算，待地图复核"},
    "shichirigahama_beach": {"lat": 35.305200, "lon": 139.513300, "note": "七里ヶ浜海岸，人工估算，待地图复核"},
    "sasuke_inari": {"lat": 35.317700, "lon": 139.536700, "note": "鎌倉市佐助2丁目 佐助稲荷神社，人工估算，待地图复核"},
    "hokokuji": {"lat": 35.320200, "lon": 139.568400, "note": "鎌倉市浄明寺2-7-4 報国寺，人工估算，待地图复核"},
    "sugimoto_dera": {"lat": 35.329800, "lon": 139.565800, "note": "鎌倉市二階堂903 杉本寺，人工估算，待地图复核"},
    "roppongi_observatory": {"lat": 35.660500, "lon": 139.729300, "note": "六本木ヒルズ森タワー52F 東京シティビュー，人工估算，待地图复核"},
}

NAMES = {
    "hkg": "香港国际机场", "cts": "新千岁机场", "otaru_korakuen": "おたる宏楽園",
    "asari_station": "朝里站",
    "otaru_canal": "小樽运河", "shukutsu_observatory": "祝津展望台", "otaru_aquarium": "小樽水族馆",
    "aotsuka_shokudo": "青塚食堂", "tenguyama_ropeway": "天狗山缆车",
    "sakaimachi": "堺町通り", "kitaichi_glass": "北一硝子",
    "otaru_musicbox": "小樽音乐盒堂", "hnd": "羽田机场", "kawaguchiko": "河口湖",
    "haostay": "HAOSTAY 河口湖", "oishi_park": "大石公园", "music_forest": "河口湖音乐之森美术馆",
    "ropeway": "天上山公园缆车", "shinjuku_station": "新宿站", "hotel_sunroute_shinjuku": "Hotel Sunroute Plaza Shinjuku 新宿灿路都广场大饭店",
    "meiji_jingu": "明治神宫", "shibuya_crossing": "涩谷十字路口", "shinjuku_gyoen": "新宿御苑",
    "sensoji": "浅草寺", "ueno_park": "上野公园", "akihabara": "秋叶原", "tsukiji": "筑地场外市场",
    "ginza": "银座", "disneyland": "东京迪士尼乐园", "disneysea": "东京迪士尼海洋",
    "nrt": "成田机场", "hotel_ginnan": "Hotel Ginnan 筑地",
    "ofuna_station": "大船站", "kamakura_station": "镰仓站",
    "shichirigahama_station": "七里ヶ浜站", "shichirigahama_beach": "七里ヶ浜海滩",
    "sasuke_inari": "佐助稲荷神社", "hokokuji": "报国寺（竹寺）",
    "sugimoto_dera": "杉本寺", "roppongi_observatory": "六本木观景台（TOKYO CITY VIEW）",
}


def search(q: str) -> dict | None:
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(
        {"q": q, "format": "jsonv2", "limit": 1, "accept-language": "zh,ja,en"}
    )
    req = urllib.request.Request(url, headers={"User-Agent": "JP2026-TripPlan/1.0 (personal travel plan)"})
    with urllib.request.urlopen(req, timeout=25) as resp:
        data = json.load(resp)
    if not data:
        return None
    d = data[0]
    return {
        "lat": round(float(d["lat"]), 6),
        "lon": round(float(d["lon"]), 6),
        "display_name": d.get("display_name", ""),
        "osm_type": d.get("osm_type"),
        "osm_id": d.get("osm_id"),
        "query_used": q,
    }


def main() -> None:
    results = {}
    for key, queries in QUERIES.items():
        if key in results:
            continue
        for q in queries:
            try:
                hit = search(q)
            except Exception as exc:  # noqa: BLE001
                print(f"[ERR] {key} / {q}: {exc}")
                hit = None
            time.sleep(1.1)
            if hit:
                results[key] = hit
                print(f"[OK ] {key:18s} {hit['lat']:9.5f} {hit['lon']:10.5f}  {hit['display_name'][:60]}")
                break
            print(f"[MISS] {key} / {q}")
        if key not in results:
            if key in MANUAL:
                m = MANUAL[key]
                results[key] = {"lat": m["lat"], "lon": m["lon"], "display_name": m["note"],
                                "osm_type": "manual", "osm_id": None, "query_used": "manual"}
                print(f"[MAN ] {key:18s} {m['lat']:9.5f} {m['lon']:10.5f}  {m['note']}")
            else:
                print(f"[FAIL] {key} 未找到，请手动补录")
    OUT.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")

    clean = {
        key: {"id": key, "name": NAMES.get(key, key), "lat": v["lat"], "lon": v["lon"],
              "source": "manual" if v["osm_type"] == "manual" else "OpenStreetMap/Nominatim",
              "display_name": v["display_name"]}
        for key, v in results.items()
    }
    OUT_CLEAN.write_text(json.dumps(clean, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n已写入 {OUT} 与 {OUT_CLEAN}，共 {len(results)}/{len(QUERIES)} 个地点")


if __name__ == "__main__":
    main()
