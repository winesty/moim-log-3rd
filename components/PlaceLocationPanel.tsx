"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Place } from "@/lib/types";
import { distanceMeters, formatDistance, getCurrentPositionKo, kakaoMapLink } from "@/lib/geo";

export default function PlaceLocationPanel({ place }: { place: Place }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const hasLocation = place.lat != null && place.lng != null;
  const point = hasLocation ? { lat: place.lat as number, lng: place.lng as number } : null;

  async function saveHere() {
    setBusy(true);
    setMessage(null);
    try {
      const pos = await getCurrentPositionKo({ highAccuracy: true });

      // 오차가 크면 엉뚱한 위치가 저장될 수 있으니 한 번 물어본다 (실내·지하 등)
      if (pos.accuracy > 200 && !confirm(`위치 정확도가 낮아요 (오차 약 ${Math.round(pos.accuracy)}m).\n그래도 저장할까요?`)) {
        return;
      }
      // 이미 저장된 위치와 많이 다르면(집에서 눌렀을 때 등) 덮어쓰기 전에 확인한다
      if (point) {
        const moved = distanceMeters(point, pos);
        if (moved > 100 && !confirm(`이미 저장된 위치와 ${formatDistance(moved)} 떨어져 있어요.\n지금 위치로 바꿀까요?`)) {
          return;
        }
      }

      const res = await fetch(`/api/places/${place.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ lat: pos.lat, lng: pos.lng }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setMessage({ text: data.error ?? "저장하지 못했어요. 잠시 후 다시 시도해주세요.", ok: false });
        return;
      }
      setMessage({ text: `지금 위치로 저장했어요 (오차 약 ${Math.round(pos.accuracy)}m)`, ok: true });
      router.refresh();
    } catch (e: any) {
      setMessage({ text: e?.message ?? "위치를 가져오지 못했어요.", ok: false });
    } finally {
      setBusy(false);
    }
  }

  async function clearLocation() {
    if (!confirm("저장된 위치를 지울까요? (장소 자체는 지워지지 않아요)")) return;
    setBusy(true);
    setMessage(null);
    const res = await fetch(`/api/places/${place.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ clear: true }),
    });
    setBusy(false);
    if (!res.ok) {
      setMessage({ text: "지우지 못했어요. 잠시 후 다시 시도해주세요.", ok: false });
      return;
    }
    setMessage({ text: "위치를 지웠어요.", ok: true });
    router.refresh();
  }

  return (
    <div className="mb-4 bg-white border border-[#ddd8ca] rounded-xl p-4">
      <p className="text-xs text-[#a09c8c] mb-1">위치</p>
      {hasLocation ? (
        <p className="text-sm text-[#2b2a26] mb-3">
          📍 위치가 저장돼 있어요 <span className="text-xs text-[#a09c8c]">({point!.lat.toFixed(5)}, {point!.lng.toFixed(5)})</span>
        </p>
      ) : (
        <p className="text-sm text-[#7a7768] mb-3">
          아직 위치가 없어요. 이 장소에 있을 때 아래 버튼을 눌러 저장해두면, 장소 목록에서 &quot;가까운 순&quot;으로 볼 수 있어요.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={saveHere}
          disabled={busy}
          className="px-3 py-2 bg-[#2b2a26] text-white text-sm disabled:opacity-50"
        >
          {busy ? "위치 확인 중..." : hasLocation ? "📍 위치 다시 저장" : "📍 지금 위치로 저장"}
        </button>
        {hasLocation && (
          <button type="button" onClick={clearLocation} disabled={busy} className="px-3 py-2 border border-[#ddd8ca] bg-white text-sm disabled:opacity-50">
            위치 지우기
          </button>
        )}
        {/* 새 탭으로 열면 아이폰에서는 "뒤로 가기"가 안 돼서 앱으로 돌아오기 어렵다. 같은 탭에서 열어 뒤로 가기로 돌아오게 한다. */}
        <a
          href={kakaoMapLink(place.name, point)}
          className="px-3 py-2 border border-[#ddd8ca] bg-white text-sm no-underline text-[#2b2a26]"
        >
          🗺 지도에서 보기
        </a>
      </div>

      {message && <p className={`text-xs mt-2 ${message.ok ? "text-[#3d7a4a]" : "text-[#a34a3a]"}`}>{message.text}</p>}
    </div>
  );
}
