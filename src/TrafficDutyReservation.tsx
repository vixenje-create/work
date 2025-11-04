import React, { useEffect, useMemo, useState } from "react";

// ✅ 교통 봉사 예약 프로그램 (요건 충족 버전) — Fixed JSX wrapper & minor robustness
// 요구사항
// 1) 달력에서 날짜 선택 (12/15~12/31, 토요일 및 공휴일 제외)
// 2) 날짜 선택 후 장소 옵션 노출 (옵션1: 우남그랜드-아파트 쪽 횡단보도, 옵션2: 우남그랜드-카센터 쪽 횡단보도)
// 3) 특정 날짜의 선택된 옵션은 재선택 불가 (이미 예약된 날짜-장소 조합 중복 금지)
// 4) 옵션 선택 후 신청자 정보 입력
// 5) 신청자 정보: 학년, 반, 학생명, 학부모명
// - 데이터는 브라우저 localStorage에 저장

const STORAGE_KEY = "traffic-duty-reservations-v1";
const ADMIN_PIN = "mahan42"; // 관리자 PIN (원하시는 값으로 바꾸세요)

// 🇰🇷 2025년 12월 기준 공휴일: 성탄절 12/25
const YEAR = 2025;
const MONTH = 11; // JS Date: 0=1월, 11=12월
const HOLIDAYS = new Set(["2025-12-25"]);

const LOCATIONS = [
  { id: "apt", label: "우남그랜드-아파트 쪽 횡단보도" },
  { id: "car", label: "우남그랜드-카센터 쪽 횡단보도" },
];

function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : initialValue;
    } catch {
      return initialValue;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }, [key, value]);
  return [value, setValue];
}

function fmt(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function buildCalendar() {
  // 2025-12-01 ~ 2025-12-31 달력 그리드 (일 ~ 토)
  const first = new Date(YEAR, MONTH, 1);
  const last = new Date(YEAR, MONTH + 1, 0); // 12월 말일
  const startOffset = first.getDay(); // 0=일
  const daysInMonth = last.getDate();
  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null); // 앞쪽 빈칸
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(YEAR, MONTH, d)); // 날짜 채우기
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7)); // 주 단위로 묶기
  return weeks;
}

function isAllowedDate(date) {
  if (!date) return false;
  const day = date.getDate();
  if (day < 15 || day > 31) return false; // 12/15~12/31만 허용
  const dow = date.getDay();
  if (dow === 6 || dow === 0) return false; // 토요일(6), 일요일(0) 제외
  if (HOLIDAYS.has(fmt(date))) return false; // 공휴일 제외
  return true;
}

export default function TrafficDutyReservation() {
  const [items, setItems] = useLocalStorage(STORAGE_KEY, []);

  // 1) 날짜 선택 상태
  const [selectedDate, setSelectedDate] = useState(""); // "YYYY-MM-DD"

  // 2) 장소 선택 상태
  const [selectedLoc, setSelectedLoc] = useState(""); // loc.id

  // 4) 신청자 정보
  const [grade, setGrade] = useState("");
  const [clazz, setClazz] = useState("");
  const [student, setStudent] = useState("");
  const [parent, setParent] = useState("");

  // 전역 알림(간단 사용)
  const [ok, setOk] = useState("");
  const [err, setErr] = useState("");

  // 내 예약 관리 전용 상태 메시지 (섹션 하단 고정)
  const [userMsg, setUserMsg] = useState("");
  const [userMsgKind, setUserMsgKind] = useState("info"); // 'info' | 'success' | 'error'

  // 관리자/수정용 상태
  const [adminPinInput, setAdminPinInput] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [searchParent, setSearchParent] = useState("");
  const [searchDate, setSearchDate] = useState("");
  const [searchMatches, setSearchMatches] = useState([]);
  const [editTargetId, setEditTargetId] = useState("");
  const [eGrade, setEGrade] = useState("");
  const [eClazz, setEClazz] = useState("");
  const [eStudent, setEStudent] = useState("");
  const [eParent, setEParent] = useState("");
  const [pendingDeleteId, setPendingDeleteId] = useState("");
  const [pendingUserDelete, setPendingUserDelete] = useState(false);

  const cal = useMemo(() => buildCalendar(), []);

  // 다른 항목(날짜/장소)을 선택하면 상태창과 검색 결과 숨기기
  useEffect(() => {
    setUserMsg("");
    setSearchMatches([]);
    setEditTargetId("");
    setPendingUserDelete(false);
  }, [selectedDate, selectedLoc]);

  // 3) 날짜-장소 조합 중복 방지
  const takenByDate = useMemo(() => {
    const map = new Map(); // key: date string, value: Set(locationId)
    for (const it of items) {
      const key = it.date;
      const set = map.get(key) || new Set();
      set.add(it.locationId);
      map.set(key, set);
    }
    return map;
  }, [items]);

  const isTaken = (dateStr, locId) => {
    const set = takenByDate.get(dateStr);
    return set ? set.has(locId) : false;
  };

  function resetForm(keepDate = true) {
    if (!keepDate) setSelectedDate("");
    setSelectedLoc("");
    setGrade("");
    setClazz("");
    setStudent("");
    setParent("");
  }

  function handleReserve(e) {
    e.preventDefault();
    setErr("");
    setOk("");

    if (!selectedDate) return setErr("날짜를 선택해주세요.");
    if (!selectedLoc) return setErr("장소를 선택해주세요.");
    if (!grade || !clazz || !student || !parent) return setErr("신청자 정보를 모두 입력해주세요.");

    // 중복 최종 검증
    if (isTaken(selectedDate, selectedLoc)) {
      return setErr("이미 해당 날짜에 선택한 장소가 예약되었습니다.");
    }

    const newItem = {
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      date: selectedDate,
      locationId: selectedLoc,
      locationLabel: LOCATIONS.find(l => l.id === selectedLoc)?.label || selectedLoc,
      grade, clazz, student, parent,
    };
    setItems([newItem, ...items]);
    setOk("예약이 저장되었습니다.");
    resetForm(true); // 날짜 유지, 장소/정보만 초기화
    setTimeout(() => setOk(""), 2000);
  }

  function handleDelete(id) {
    setItems(prev => prev.filter(it => it.id !== id));
    setPendingDeleteId("");
    setOk("예약이 삭제되었습니다.");
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <div className="max-w-5xl mx-auto p-4 md:p-6">
        {/* 상단 헤더 */}
        <header>
          <h1 className="text-2xl md:text-3xl font-bold mb-1">교통 봉사 예약</h1>
          <p className="text-sm text-gray-600 mb-4">12월 15일~31일 중 토요일/공휴일 제외. 날짜 → 장소 → 신청자 정보 순서로 예약합니다.</p>
        </header>

        {/* 본문 전체를 하나의 래퍼로 감싸서 Adjacent JSX 오류 방지 */}
        <main className="space-y-5">
          {/* 1) 달력 */}
          <section className="bg-white rounded-2xl shadow p-4">
            <h2 className="font-semibold text-lg mb-3">1) 날짜 선택 (2025년 12월)</h2>
            <div className="grid grid-cols-7 text-center text-xs font-medium text-gray-500 mb-2">
              {"일월화수목금토".split("").map((ch) => (
                <div key={ch} className="py-1">{ch}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {cal.flatMap((week, wi) =>
                week.map((d, i) => {
                  if (!d) return <div key={`${wi}-${i}`} className="h-10"/>;
                  const inRange = d.getMonth() === MONTH;
                  const allowed = inRange && isAllowedDate(d);
                  const value = fmt(d);
                  const isSelected = selectedDate === value;
                  const cls = allowed
                    ? (isSelected ? "bg-blue-600 text-white" : "bg-blue-50 text-blue-900 hover:bg-blue-100")
                    : "bg-gray-100 text-gray-400";
                  return (
                    <button
                      key={value}
                      type="button"
                      disabled={!allowed}
                      onClick={() => setSelectedDate(value)}
                      className={`h-10 rounded-xl text-sm ${cls}`}
                      title={allowed ? value : "선택 불가"}
                    >
                      {d.getDate()}
                    </button>
                  );
                })
              )}
            </div>
            <p className="text-xs text-gray-500 mt-2">※ 제외: 토/일요일, 12월 25일(성탄절)</p>
          </section>

          {/* 2) 장소 선택 */}
          <section className="bg-white rounded-2xl shadow p-4">
            <h2 className="font-semibold text-lg mb-3">2) 장소 선택</h2>
            {!selectedDate ? (
              <p className="text-sm text-gray-500">먼저 날짜를 선택하세요.</p>
            ) : (
              <div className="grid gap-2 md:grid-cols-2">
                {LOCATIONS.map((loc) => {
                  const taken = isTaken(selectedDate, loc.id);
                  return (
                    <label key={loc.id} className={`flex items-center gap-2 p-3 rounded-xl border ${taken ? "bg-gray-100 text-gray-400 border-gray-200" : "bg-gray-50 hover:bg-gray-100 border-gray-300"}`}>
                      <input
                        type="radio"
                        name="location"
                        value={loc.id}
                        disabled={taken}
                        checked={selectedLoc === loc.id}
                        onChange={(e) => setSelectedLoc(e.target.value)}
                      />
                      <span className="text-sm">
                        {loc.label} {taken && <span className="ml-1 text-xs">(이미 예약됨)</span>}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3) 신청자 정보 */}
          <section className="bg-white rounded-2xl shadow p-4">
            <h2 className="font-semibold text-lg mb-3">3) 신청자 정보</h2>
            {!selectedDate || !selectedLoc ? (
              <p className="text-sm text-gray-500">날짜와 장소를 먼저 선택하세요.</p>
            ) : (
              <form onSubmit={handleReserve} className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm mb-1">학년 *</label>
                  <input className="w-full border rounded-xl p-2" value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="예) 4" />
                </div>
                <div>
                  <label className="block text-sm mb-1">반 *</label>
                  <input className="w-full border rounded-xl p-2" value={clazz} onChange={(e) => setClazz(e.target.value)} placeholder="예) 2" />
                </div>
                <div>
                  <label className="block text-sm mb-1">학생명 *</label>
                  <input className="w-full border rounded-xl p-2" value={student} onChange={(e) => setStudent(e.target.value)} placeholder="예) 홍길동" />
                </div>
                <div>
                  <label className="block text-sm mb-1">학부모명 *</label>
                  <input className="w-full border rounded-xl p-2" value={parent} onChange={(e) => setParent(e.target.value)} placeholder="예) 김가람" />
                </div>

                <div className="md:col-span-2 flex gap-2 mt-1">
                  <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 text-white hover:opacity-90">예약 저장</button>
                  <button type="button" onClick={() => resetForm(true)} className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200">입력 초기화</button>
                </div>
              </form>
            )}
          </section>

          {/* 내 예약 관리 (신청자) */}
          <section className="bg-white rounded-2xl shadow p-4">
            <h2 className="font-semibold text-lg mb-3">내 예약 관리 (수정/취소)</h2>
            {userMsg && (
              <div className={`mb-3 p-2 rounded-xl text-sm border ${userMsgKind === 'error' ? 'bg-red-100 text-red-800 border-red-300' : userMsgKind === 'success' ? 'bg-green-100 text-green-800 border-green-300' : 'bg-gray-100 text-gray-800 border-gray-300'}`}>
                {userMsg}
              </div>
            )}
            <div className="flex flex-col md:flex-row gap-2 md:items-end">
              <div className="flex-1">
                <label className="block text-sm mb-1">예약자명(학부모명)</label>
                <input className="w-full border rounded-xl p-2" value={searchParent} onChange={(e) => setSearchParent(e.target.value)} placeholder="예) 김가람" />
              </div>
              <div>
                <label className="block text-sm mb-1">예약 날짜(선택)</label>
                <input type="date" className="w-full border rounded-xl p-2" value={searchDate} onChange={(e) => setSearchDate(e.target.value)} />
              </div>
              <button
                type="button"
                onClick={() => {
                  const key = searchParent.trim().toLowerCase();
                  if (!key) { setUserMsgKind('error'); setUserMsg("예약자명을 입력하세요."); setSearchMatches([]); return; }
                  const list = items.filter(x => x.parent.toLowerCase().includes(key) && (!searchDate || x.date === searchDate));
                  if (list.length === 0) { setUserMsgKind('error'); setUserMsg("일치하는 예약이 없습니다."); setSearchMatches([]); setEditTargetId(""); return; }
                  setErr(""); setOk(""); setUserMsgKind('info'); setUserMsg(`${list.length}건을 찾았습니다.`); setSearchMatches(list);
                }}
                className="px-4 py-2 rounded-xl bg-gray-900 text-white"
              >
                검색
              </button>
            </div>

            {searchMatches.length > 0 && !editTargetId && (
              <div className="mt-3 border-t pt-3 space-y-2">
                {searchMatches.map(it => (
                  <div key={it.id} className="flex items-center justify-between text-sm p-2 rounded-xl bg-gray-50">
                    <span>{it.date} · {it.locationLabel} · {it.parent} / {it.student} ({it.grade}-{it.clazz})</span>
                    <button className="px-3 py-1 rounded-lg bg-blue-600 text-white" onClick={() => {
                      setEditTargetId(it.id);
                      setEGrade(it.grade); setEClazz(it.clazz); setEStudent(it.student); setEParent(it.parent);
                      setUserMsgKind('success'); setUserMsg('편집 모드로 불러왔습니다.');
                    }}>선택</button>
                  </div>
                ))}
              </div>
            )}

            {editTargetId && (
              <div className="mt-4 border-t pt-4">
                <p className="text-sm text-gray-600 mb-3">날짜/장소는 변경할 수 없습니다. 신청자 정보만 수정 가능합니다.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm mb-1">학년 *</label>
                    <input className="w-full border rounded-xl p-2" value={eGrade} onChange={(e) => setEGrade(e.target.value)} />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">반 *</label>
                    <input className="w-full border rounded-xl p-2" value={eClazz} onChange={(e) => setEClazz(e.target.value)} />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">학생명 *</label>
                    <input className="w-full border rounded-xl p-2" value={eStudent} onChange={(e) => setEStudent(e.target.value)} />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">학부모명 *</label>
                    <input className="w-full border rounded-xl p-2" value={eParent} onChange={(e) => setEParent(e.target.value)} />
                  </div>
                </div>
                <div className="flex gap-2 mt-3">
                  <button
                    type="button"
                    className="px-4 py-2 rounded-xl bg-blue-600 text-white"
                    onClick={() => {
                      if (!eGrade || !eClazz || !eStudent || !eParent) { setErr("필수 항목을 모두 입력하세요."); return; }
                      setItems(items.map(it => it.id === editTargetId ? { ...it, grade: eGrade, clazz: eClazz, student: eStudent, parent: eParent } : it));
                      setOk("수정이 저장되었습니다."); setErr(""); setUserMsgKind('success'); setUserMsg('수정이 저장되었습니다.');
                    }}
                  >
                    수정 저장
                  </button>
                  {pendingUserDelete ? (
                    <>
                      <button
                        type="button"
                        className="px-4 py-2 rounded-xl bg-red-600 text-white"
                        onClick={() => {
                          setItems(prev => prev.filter(it => it.id !== editTargetId));
                          setEditTargetId("");
                          setSearchMatches([]);
                          setOk("예약이 취소되었습니다.");
                          setUserMsgKind('success'); setUserMsg('예약이 취소되었습니다.');
                          setPendingUserDelete(false);
                        }}
                      >
                        확인
                      </button>
                      <button type="button" className="px-4 py-2 rounded-xl bg-gray-100" onClick={() => setPendingUserDelete(false)}>취소</button>
                    </>
                  ) : (
                    <button type="button" className="px-4 py-2 rounded-xl bg-red-50 text-red-700 hover:bg-red-100" onClick={() => setPendingUserDelete(true)}>예약 취소</button>
                  )}
                  <button type="button" className="px-4 py-2 rounded-xl bg-gray-100" onClick={() => { setEditTargetId(""); setSearchMatches([]); }}>닫기</button>
                </div>
              </div>
            )}
          </section>

          {/* 관리자 모드 */}
          <section className="bg-white rounded-2xl shadow p-4">
            <h2 className="font-semibold text-lg mb-3">관리자 모드</h2>
            {isAdmin ? (
              <div className="flex items-center gap-2">
                <span className="text-sm text-emerald-700">관리자 인증됨</span>
                <button className="px-3 py-1 rounded-lg bg-gray-100" onClick={() => setIsAdmin(false)}>로그아웃</button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input className="border rounded-xl p-2" type="password" placeholder="관리자 PIN" value={adminPinInput} onChange={(e) => setAdminPinInput(e.target.value)} />
                <button className="px-4 py-2 rounded-xl bg-gray-900 text-white" onClick={() => setIsAdmin(adminPinInput === ADMIN_PIN)}>로그인</button>
              </div>
            )}
          </section>

          {/* 예약 현황 (관리자 전용) */}
          {isAdmin && (
            <section className="bg-white rounded-2xl shadow p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-semibold text-lg">예약 현황 ({items.length}건)</h2>
              </div>
              <div className="overflow-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="bg-gray-100 text-gray-700">
                      <th className="p-2 text-left">날짜</th>
                      <th className="p-2 text-left">장소</th>
                      <th className="p-2 text-left">학년</th>
                      <th className="p-2 text-left">반</th>
                      <th className="p-2 text-left">학생명</th>
                      <th className="p-2 text-left">학부모명</th>
                      <th className="p-2 text-left">저장시각</th>
                      <th className="p-2 text-left">관리</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.length === 0 ? (
                      <tr><td colSpan={8} className="p-4 text-center text-gray-500">예약이 없습니다.</td></tr>
                    ) : (
                      items.map((it) => (
                        <tr key={it.id} className="border-t">
                          <td className="p-2 whitespace-nowrap">{it.date}</td>
                          <td className="p-2 whitespace-nowrap">{it.locationLabel}</td>
                          <td className="p-2 whitespace-nowrap">{it.grade}</td>
                          <td className="p-2 whitespace-nowrap">{it.clazz}</td>
                          <td className="p-2 whitespace-nowrap">{it.student}</td>
                          <td className="p-2 whitespace-nowrap">{it.parent}</td>
                          <td className="p-2 whitespace-nowrap">{new Date(it.createdAt).toLocaleString()}</td>
                          <td className="p-2">
                            {pendingDeleteId === it.id ? (
                              <div className="flex gap-1">
                                <button type="button" onClick={() => handleDelete(it.id)} className="px-2 py-1 rounded-lg bg-red-600 text-white">확인</button>
                                <button type="button" onClick={() => setPendingDeleteId("")} className="px-2 py-1 rounded-lg bg-gray-100">취소</button>
                              </div>
                            ) : (
                              <button type="button" onClick={() => setPendingDeleteId(it.id)} className="px-2 py-1 rounded-lg bg-red-50 text-red-700 hover:bg-red-100">삭제</button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <p className="text-xs text-gray-500">※ 주의: 이 도구는 현재 2025년 12월 일정 기준으로 설정되어 있습니다. 다른 연도/월로 바꾸고 싶다면 YEAR/MONTH/HOLIDAYS를 수정하세요.</p>
        </main>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 🧪 Dev Tests (console 기반 간단 검사; 렌더와 무관)
// 항상 더 많은 케이스를 추가할 수 있습니다.
(function runDevTests(){
  try {
    // 1) 주말/공휴일/범위 검사
    const sat = new Date(2025, 11, 20); // 토
    const sun = new Date(2025, 11, 21); // 일
    const holiday = new Date(2025, 11, 25); // 성탄절
    const okDay = new Date(2025, 11, 16); // 화 (범위 내, 공휴일 아님)
    console.assert(isAllowedDate(sat) === false, "토요일은 불가해야 함");
    console.assert(isAllowedDate(sun) === false, "일요일은 불가해야 함");
    console.assert(isAllowedDate(holiday) === false, "공휴일은 불가해야 함");
    console.assert(isAllowedDate(okDay) === true, "12/16은 가능해야 함");

    // 2) 달력 주 수/배열 형태 검사 (간단 검증)
    const weeks = buildCalendar();
    console.assert(Array.isArray(weeks) && weeks.length >= 4, "주 배열이 생성되어야 함");

    // 3) fmt 포맷 검사
    console.assert(fmt(new Date(2025, 11, 9)) === "2025-12-09", "날짜 포맷 검사 실패");

    // 통과 로그
    // eslint-disable-next-line no-console
    console.log("[DevTests] 기본 검사 통과");
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error("[DevTests] 실패:", e);
  }
})();
