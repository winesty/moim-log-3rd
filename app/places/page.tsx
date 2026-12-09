"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Place } from "@/lib/types";
import { LatLng, distanceMeters, formatDistance, getCurrentPositionKo, walkingText } from "@/lib/geo";

type PlaceWithStats = Place & { lastMeetingDate: string | null };
type SortMode = "name" | "near";

const RADII: { label: string; meters: number | null }[] = [
  { label: "500m", meters: 500 },
  { label: "1km", meters: 1000 },
  { label: "3km", meters: 3000 },
  { label: "전체", meters: null },
];

function PlaceInfo({ p }: { p: PlaceWithStats }) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex justify-between items-center gap-2">
        <span className="font-medium">{p.name}</span>
        {p.operatingStatus === "closed_suspected" && <span className="text-xs bg-[#f5e4de] text-[#8a4326] px-2 py-0.5 rounded-full">폐업 추정</span>}
      </div>
      <p className="text-sm text-[#7a7768]">
        {[p.city, p.gu, p.street, p.detail].filter(Boolean).join(" ") || "주소 미등록"}
        {p.category ? ` · ${p.category}` : ""}
      </p>
      <p className="text-xs text-[#a09c8c]">
        등록일 {p.createdAt.slice(0, 10)}
        {p.lastMeetingDate ? ` · 최근 모임 ${p.lastMeetingDate}` : ""}
      </p>
    </div>
  );
}

export default function PlacesPage() {
  const [q, setQ] = useState("");
  const [places, setPlaces] = useState<PlaceWithStats[]>([]);
  const [loading, setLoading] = useState(true);

  const [sortMode, setSortMode] = useState<SortMode>("name");
  const [myPos, setMyPos] = useState<LatLng | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [radius, setRadius] = useState<number | null>(null);

  async function load(query?: string) {
    setLoading(true);
    const res = await fetch(`/api/places${query ? `?q=${encodeURIComponent(query)}` : ""}`);
    setPlaces(await res.json());
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  // 내 위치는 이 화면(브라우저) 안에서만 쓰고, 서버로 보내거나 저장하지 않는다.
  async function locate(): Promise<boolean> {
    setLocating(true);
    setLocationError("");
    try {
      const pos = await getCurrentPositionKo();
      setMyPos({ lat: pos.lat, lng: pos.lng });
      return true;
    } catch (e: any) {
      setLocationError(e?.message ?? "위치를 가져오지 못했어요.");
      return false;
    } finally {
      setLocating(false);
    }
  }

  async function chooseSort(mode: SortMode) {
    if (mode === sortMode) return;
    if (mode === "near" && !myPos) {
      if (!(await locate())) return; // 위치를 못 얻으면 이름순에 그대로 머문다
    }
    setSortMode(mode);
  }

  async function remove(p: PlaceWithStats) {
    const res = await fetch(`/api/places/${p.id}`);
    const data = await res.json();
    const meetingCount = data.meetings?.length ?? 0;
    const menuCount = (data.currentMenu ? 1 : 0) + (data.pastMenus?.length ?? 0);
    const detail =
      meetingCount > 0 || menuCount > 0
        ? `모임 ${meetingCount}건, 메뉴 이력 ${menuCount}건과 연결돼 있어요. 삭제하면 메뉴 이력은 함께 사라지고, 모임 기록은 남지만 장소 정보가 비어보일 수 있어요.`
        : "연결된 모임이나 메뉴 이력은 없어요.";
    if (!confirm(`"${p.name}"을(를) 삭제할까요?\n\n${detail}`)) return;
    await fetch(`/api/places/${p.id}`, { method: "DELETE" });
    load(q);
  }

  // 가까운 순: 위치가 있는 장소는 가까운 순(반경 필터 적용), 위치가 없는 장소는 이름순으로 맨 아래에 모은다.
  const near = useMemo(() => {
    if (sortMode !== "near" || !myPos) return null;
    const located: { place: PlaceWithStats; meters: number }[] = [];
    const unlocated: PlaceWithStats[] = [];
    for (const p of places) {
      if (p.lat != null && p.lng != null) located.push({ place: p, meters: distanceMeters(myPos, { lat: p.lat, lng: p.lng }) });
      else unlocated.push(p);
    }
    located.sort((a, b) => a.meters - b.meters);
    unlocated.sort((a, b) => a.name.localeCompare(b.name, "ko"));
    return {
      inRange: radius == null ? located : located.filter((x) => x.meters <= radius),
      unlocated,
    };
  }, [sortMode, myPos, places, radius]);

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-medium">장소</h1>
        <div className="flex gap-2">
          <Link href="/places/import" className="text-sm px-3 py-2 border border-[#ddd8ca] bg-white rounded-lg no-underline text-[#2b2a26]">
            시트 가져오기
          </Link>
          <Link href="/places/new" className="text-sm px-3 py-2 bg-[#2b2a26] text-white rounded-lg no-underline">
            + 새 장소
          </Link>
        </div>
      </div>

      <div className="flex gap-2 mb-3">
        <input
          placeholder="장소명, 지역, 메뉴로 검색"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && load(q)}
          className="flex-1 min-w-0"
        />
        <button type="button" onClick={() => load(q)} className="px-4 py-2 bg-[#2b2a26] text-white text-sm">
          검색
        </button>
      </div>

      <div className="flex text-xs border border-[#ddd8ca] rounded-lg overflow-hidden w-fit mb-2">
        <button
          type="button"
          onClick={() => chooseSort("name")}
          className={`px-3 py-1.5 ${sortMode === "name" ? "bg-[#2b2a26] text-white" : "bg-white text-[#2b2a26]"}`}
        >
          이름순
        </button>
        <button
          type="button"
          onClick={() => chooseSort("near")}
          disabled={locating}
          className={`px-3 py-1.5 ${sortMode === "near" ? "bg-[#2b2a26] text-white" : "bg-white text-[#2b2a26]"}`}
        >
          {locating ? "📍 위치 확인 중..." : "📍 가까운 순"}
        </button>
      </div>

      {locationError && <p className="text-xs text-[#a34a3a] mb-2">{locationError}</p>}

      {sortMode === "near" && (
        <>
          <div className="flex gap-1.5 flex-wrap mb-2">
            {RADII.map((r) => (
              <button
                key={r.label}
                type="button"
                onClick={() => setRadius(r.meters)}
                className={`text-xs px-3 py-1 rounded-full border ${
                  radius === r.meters ? "bg-[#2b2a26] text-white border-[#2b2a26]" : "bg-white text-[#2b2a26] border-[#ddd8ca]"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-[#7a7768] mb-3">
            📍 현재 위치 기준 · 직선거리예요{" "}
            <button type="button" onClick={locate} disabled={locating} className="text-xs text-[#b4622f] bg-transparent p-0 underline">
              {locating ? "확인 중..." : "위치 새로고침"}
            </button>
          </p>
        </>
      )}
      {sortMode === "name" && <div className="mb-2" />}

      {!loading && places.length === 0 && <p className="text-sm text-[#7a7768]">등록된 장소가 없습니다.</p>}

      {/* 이름순(기본): 지금까지와 같은 모습, 삭제 버튼 있음 */}
      {sortMode === "name" && (
        <ul className="flex flex-col gap-2">
          {places.map((p) => (
            <li key={p.id} className="border border-[#ddd8ca] rounded-lg p-3 bg-white flex items-center gap-2">
              <Link href={`/places/${p.id}`} className="flex-1 min-w-0 no-underline text-[#2b2a26]">
                <PlaceInfo p={p} />
              </Link>
              <button
                type="button"
                onClick={() => remove(p)}
                className="text-xs px-2 py-1.5 border border-[#e0b3a3] text-[#a34a3a] bg-white whitespace-nowrap"
              >
                삭제
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* 가까운 순: 삭제 버튼 대신 거리와 도보 시간을 크게. 카드를 누르면 상세 화면으로 간다 */}
      {near && (
        <>
          {places.length > 0 && near.inRange.length === 0 && (
            <p className="text-sm text-[#7a7768] mb-2">이 반경 안에는 위치가 저장된 장소가 없어요.</p>
          )}
          <ul className="flex flex-col gap-2">
            {near.inRange.map(({ place: p, meters }) => {
              const walk = walkingText(meters);
              return (
                <li key={p.id}>
                  <Link
                    href={`/places/${p.id}`}
                    className="border border-[#ddd8ca] rounded-lg p-3 bg-white flex items-center gap-3 no-underline text-[#2b2a26]"
                  >
                    <PlaceInfo p={p} />
                    <div className="text-right shrink-0">
                      <div className="text-lg font-medium text-[#b4622f] leading-tight">{formatDistance(meters)}</div>
                      {walk && <div className="text-[11px] text-[#7a7768] mt-0.5">{walk}</div>}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>

          {near.unlocated.length > 0 &&
            (radius == null ? (
              <>
                <p className="text-xs text-[#a09c8c] mt-4 mb-2">
                  위치 미등록 ({near.unlocated.length}곳) — 장소 상세에서 &quot;📍 지금 위치로 저장&quot;으로 채울 수 있어요
                </p>
                <ul className="flex flex-col gap-2">
                  {near.unlocated.map((p) => (
                    <li key={p.id}>
                      <Link
                        href={`/places/${p.id}`}
                        className="border border-[#ddd8ca] rounded-lg p-3 bg-white flex items-center gap-3 no-underline text-[#2b2a26]"
                      >
                        <PlaceInfo p={p} />
                        <div className="text-right shrink-0 text-xs text-[#a09c8c]">📍 위치 없음</div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-xs text-[#a09c8c] mt-3">위치 미등록 {near.unlocated.length}곳은 반경 필터에서 빠져요.</p>
            ))}
        </>
      )}
    </div>
  );
}
