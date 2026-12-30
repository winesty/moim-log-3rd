"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Place } from "@/lib/types";
import { findPlacesByName } from "@/lib/storage/searchHelper";
import { CurrentPosition, getCurrentPositionKo } from "@/lib/geo";
import PostcodeEmbed, { shouldEmbedPostcode } from "@/components/PostcodeEmbed";

declare global {
  interface Window {
    daum: any;
  }
}

type MenuRow = { name: string; price: string };

export default function PlaceForm() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [postcodeOpen, setPostcodeOpen] = useState(false);
  const [gu, setGu] = useState("");
  const [street, setStreet] = useState("");
  const [detail, setDetail] = useState("");
  const [coords, setCoords] = useState<CurrentPosition | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [zonecode, setZonecode] = useState("");
  const [tel, setTel] = useState("");
  const [category, setCategory] = useState("");
  const [existingPlaces, setExistingPlaces] = useState<Place[]>([]);

  const [menuRows, setMenuRows] = useState<MenuRow[]>([{ name: "", price: "" }]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/places")
      .then((res) => res.json())
      .then(setExistingPlaces)
      .catch(() => {});
  }, []);

  // 주소 검색 결과를 칸에 채운다. (팝업 방식과 끼워 넣기 방식이 같이 쓴다)
  function applyAddress(data: any) {
    setCity(data.sido);
    setGu(data.sigungu);
    setStreet(`${data.roadAddress.replace(`${data.sido} ${data.sigungu} `, "")}`);
    setZonecode(data.zonecode);
  }

  function openAddressSearch() {
    if (!window.daum?.Postcode) {
      alert("주소 검색 스크립트를 아직 불러오는 중입니다. 잠시 후 다시 시도해주세요.");
      return;
    }
    // 휴대폰에서는 팝업창이 새 탭으로 열려서 원래 화면으로 돌아오지 못하는 일이 있어, 화면 안에 끼워 넣는다.
    // PC는 지금까지처럼 팝업창을 쓴다.
    if (shouldEmbedPostcode()) {
      setPostcodeOpen(true);
      return;
    }
    new window.daum.Postcode({ oncomplete: applyAddress }).open();
  }

  function updateMenuRow(idx: number, patch: Partial<MenuRow>) {
    setMenuRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  function addMenuRow() {
    setMenuRows((prev) => [...prev, { name: "", price: "" }]);
  }

  async function saveHere() {
    setLocating(true);
    setLocationError("");
    try {
      const pos = await getCurrentPositionKo({ highAccuracy: true });
      if (pos.accuracy > 200 && !confirm(`위치 정확도가 낮아요 (오차 약 ${Math.round(pos.accuracy)}m).\n그래도 저장할까요?`)) return;
      setCoords(pos);
    } catch (e: any) {
      setLocationError(e?.message ?? "위치를 가져오지 못했어요.");
    } finally {
      setLocating(false);
    }
  }

  async function handleSubmit() {
    if (!name.trim()) {
      alert("장소명을 입력해주세요.");
      return;
    }

    const duplicates = findPlacesByName(existingPlaces, name);
    if (duplicates.length > 0) {
      const target = duplicates[0];
      const addressHint = [target.city, target.gu, target.street].filter(Boolean).join(" ") || "주소 미등록";
      const goToExisting = confirm(
        `"${name}" 이름의 장소가 이미 있어요 (${addressHint}).\n\n확인 → 기존 장소로 이동할게요\n취소 → 그래도 새 장소로 등록할게요`
      );
      if (goToExisting) {
        router.push(`/places/${target.id}`);
        return;
      }
    }

    setSaving(true);
    const placeRes = await fetch("/api/places", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, city, gu, street, detail, zonecode, tel, category, ...(coords ? { lat: coords.lat, lng: coords.lng } : {}) }),
    });
    const place = await placeRes.json();

    const validRows = menuRows.filter((r) => r.name.trim());
    if (validRows.length > 0) {
      await fetch(`/api/places/${place.id}/menu-snapshots`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          effectiveDate: new Date().toISOString().slice(0, 10),
          items: validRows.map((r) => ({ name: r.name, price: r.price ? Number(r.price) : undefined })),
        }),
      });
    }

    setSaving(false);
    router.push(`/places/${place.id}`);
  }

  return (
    <div className="bg-white border border-[#ddd8ca] rounded-2xl p-5 flex flex-col gap-5">
      <div>
        <label className="text-xs text-[#7a7768] block mb-1">장소명</label>
        <input placeholder="예: 을지로 노가리 골목" value={name} onChange={(e) => setName(e.target.value)} className="w-full" />
      </div>

      <div>
        <label className="text-xs text-[#7a7768] block mb-1">주소</label>
        <div className="flex gap-2">
          <input value={[city, gu, street].filter(Boolean).join(" ")} readOnly placeholder="주소 검색을 눌러주세요" className="flex-1 bg-[#faf8f3]" />
          <button type="button" onClick={openAddressSearch} className="px-3 py-2 border border-[#ddd8ca] bg-white text-sm whitespace-nowrap">
            주소 검색
          </button>
        </div>
      {postcodeOpen && (
        <PostcodeEmbed
          onComplete={(data) => {
            applyAddress(data);
            setPostcodeOpen(false);
          }}
          onClose={() => setPostcodeOpen(false)}
        />
      )}
        {zonecode && <p className="text-xs text-[#a09c8c] mt-1">우편번호 {zonecode}</p>}
        <input placeholder="상세주소 (예: 1층, 지하1층, 2동 301호)" value={detail} onChange={(e) => setDetail(e.target.value)} className="w-full mt-2" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-[#7a7768] block mb-1">전화번호</label>
          <input placeholder="02-1234-5678" value={tel} onChange={(e) => setTel(e.target.value)} className="w-full" />
        </div>
        <div>
          <label className="text-xs text-[#7a7768] block mb-1">분류</label>
          <input placeholder="한식, Coffee 등" value={category} onChange={(e) => setCategory(e.target.value)} className="w-full" />
        </div>
      </div>

      <div>
        <label className="text-xs text-[#7a7768] block mb-1">위치</label>
        {coords ? (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm text-[#2b2a26]">
              📍 지금 위치로 저장돼요 <span className="text-xs text-[#a09c8c]">(오차 약 {Math.round(coords.accuracy)}m)</span>
            </span>
            <button type="button" onClick={() => setCoords(null)} className="text-xs text-[#a34a3a] bg-transparent p-0 underline">
              지우기
            </button>
          </div>
        ) : (
          <>
            <button type="button" onClick={saveHere} disabled={locating} className="px-3 py-2 border border-[#ddd8ca] bg-white text-sm disabled:opacity-50">
              {locating ? "위치 확인 중..." : "📍 지금 위치로 저장"}
            </button>
            <p className="text-xs text-[#a09c8c] mt-1">이 장소에 있을 때 누르면, 나중에 &quot;가까운 순&quot;으로 볼 수 있어요. (나중에 장소 상세에서도 저장할 수 있어요)</p>
          </>
        )}
        {locationError && <p className="text-xs text-[#a34a3a] mt-1">{locationError}</p>}
      </div>

      <div className="border border-[#ddd8ca] rounded-lg p-3">
        <p className="text-sm font-medium mb-1">메뉴</p>
        <p className="text-xs text-[#a09c8c] mb-2">오늘 날짜 기준으로 버전이 저장되고, 나중에 갱신해도 지금 입력한 내용은 이력으로 남습니다.</p>
        {menuRows.map((row, idx) => (
          <div key={idx} className="flex gap-2 mb-2">
            <input
              placeholder="메뉴명"
              value={row.name}
              onChange={(e) => updateMenuRow(idx, { name: e.target.value })}
              className="flex-1 text-sm"
            />
            <input
              type="number"
              placeholder="가격"
              value={row.price}
              onChange={(e) => updateMenuRow(idx, { price: e.target.value })}
              className="w-28 text-sm"
            />
          </div>
        ))}
        <button type="button" onClick={addMenuRow} className="text-xs px-2 py-1 border border-dashed border-[#ddd8ca] bg-white">
          + 메뉴 추가
        </button>
      </div>

      <button type="button" onClick={handleSubmit} disabled={saving} className="w-full py-3 bg-[#2b2a26] text-white text-sm disabled:opacity-50">
        {saving ? "저장 중..." : "장소 저장"}
      </button>
    </div>
  );
}
