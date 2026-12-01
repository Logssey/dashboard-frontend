# 보안 기능 검사 주기 안내

2026-12-01 확인. `ScanCadence`는 IaC의 기존 `Badge tone="primary"` 디자인을 재사용한다.
배지는 설정된 실행 방식 안내이며, 현재 워커/CI의 가동 여부나 최근 검사 성공을 나타내지 않는다.
서버에서 실제 스케줄 설정을 공통 API로 제공하지 않으므로 변경 가능한 기본값은 `기본`으로 표시한다.
스케줄, 승인 범위, 자동 실행 여부를 이 UI 변경으로 수정하지 않는다.

| 영역 | 확인한 실행 방식 | 확인한 코드/설정 |
| --- | --- | --- |
| 시크릿 | 기본 6시간 간격. 활성 연결 및 승인 범위, scheduler/provider 활성화 조건 적용. 직접 요청 가능 | dashboard-backend `secret-worker/src/main/resources/application.properties`의 `SECRET_SCAN_INTERVAL:6h`, `SecretSchedulePoller`, `SecretScheduleRepository` |
| IaC | 매일 03:00 KST 자산 수집, PR 분석 | infrastructure `deploy/logssey-dashboard/logssey-iac-collector.timer`, `.github/workflows/iac-gate.yml` |
| 이미지 | 기본 매일 04:30 KST 실행 중인 이미지 재검사, CI 검사. 운영 이미지 목록은 03:17/09:17/15:17/21:17 KST 수집 | dashboard-backend `ReachRescanJob` (`logssey.reach.rescan.cron`, `-`로 끌 수 있음), `deploy/reach/ci/README.md`; gitops `reach/l1/collector-cronjob.yaml` |
| 코드 | main/develop 대상 PR 및 push, 수동 CI 실행. 대시보드 업로드는 develop push만 | GitHub Logssey/service-backend, Logssey/service-frontend의 develop `.github/workflows/code-scan.yml` 원문 확인 |
| 런타임 | 연결된 Falco/Tetragon 센서의 이벤트 수집 | dashboard-backend runtime ingest, frontend `RuntimePage` 센서 상태. 화면 조회 30초 갱신/유지보수 cron은 검사 주기로 표기하지 않음 |
| 컴플라이언스 | 사용자가 범위를 정해 작업 등록 → 워커가 실행. 자동 예약 생성 스케줄러 없음 | dashboard-backend `docs/compliance-deployment.md`, `ComplianceJobService`, `ComplianceJobPoller`. 10초 작업 대기열 폴링을 점검 주기로 표기하지 않음 |

검토 시 frontend 기준 커밋: `32b80be`; backend origin/develop 기준: `66973dc`.
호스트 환경변수나 GitHub Actions의 현재 활성화 상태를 읽은 값은 아니다.
주기를 변경할 때는 해당 설정과 이 안내를 함께 갱신하거나, 향후 실행 상태 API에서 실제 설정을 내려주도록 바꾼다.
