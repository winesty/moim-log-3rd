// 위치·거리 관련 도구. 거리 계산은 전부 브라우저(또는 서버) 안에서 하고, 내 위치를 서버에 저장하지 않는다.

export interface LatLng {
  lat: number;
  lng: number;
}

export interface CurrentPosition extends LatLng {
  /** 오차 반경(미터) */
  accuracy: number;
}

export function isValidLatLng(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/** 두 지점 사이의 직선거리(미터). 실제 걷거나 운전하는 길과는 다르다. */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 1km 미만은 미터, 이상은 킬로미터(소수점 한 자리)로 보여준다. */
export function formatDistance(meters: number): string {
  const rounded = Math.round(meters);
  if (rounded < 1000) return `${rounded}m`;
  return `${(meters / 1000).toFixed(1)}km`;
}

/** 직선거리를 분당 약 80m(시속 4.8km)로 걷는다고 어림잡은 도보 시간. 2km를 넘으면 의미가 없어서 보여주지 않는다. */
export function walkingText(meters: number): string | null {
  // 화면에 보이는 거리(반올림한 값)와 도보 시간이 어긋나 보이지 않도록, 같은 반올림 값으로 계산한다.
  const m = Math.round(meters);
  if (m > 2000) return null;
  if (m <= 80) return "도보 1분 이내";
  return `도보 약 ${Math.round(m / 80)}분`;
}

/** 카카오맵 링크(키 없이 열리는 공개 링크). 위치가 있으면 그 지점을, 없으면 이름으로 검색한다. */
export function kakaoMapLink(name: string, point?: LatLng | null): string {
  const encoded = encodeURIComponent(name);
  return point ? `https://map.kakao.com/link/map/${encoded},${point.lat},${point.lng}` : `https://map.kakao.com/link/search/${encoded}`;
}

/** 휴대폰/브라우저의 현재 위치를 가져온다. 실패하면 사용자에게 그대로 보여줄 수 있는 한국어 메시지로 reject한다. */
export function getCurrentPositionKo(options: { highAccuracy?: boolean } = {}): Promise<CurrentPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("이 브라우저에서는 위치 기능을 쓸 수 없어요."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      (err) => {
        const message =
          err.code === 1
            ? "위치 사용이 허용되지 않았어요. 브라우저(또는 휴대폰) 설정에서 이 사이트의 위치 권한을 허용해주세요."
            : err.code === 3
              ? "위치를 가져오는 데 시간이 너무 오래 걸렸어요. 잠시 후 다시 시도해주세요."
              : "현재 위치를 알 수 없어요. 잠시 후 다시 시도해주세요.";
        reject(new Error(message));
      },
      options.highAccuracy
        ? { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
        : { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  });
}
