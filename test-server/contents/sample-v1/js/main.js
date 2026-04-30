// JS 상대경로 로드 검증: 이 파일이 실행되면 JS 로드 성공
console.log('[sample] main.js 로드 성공');

function log(msg) {
  const el = document.getElementById('log');
  const time = new Date().toLocaleTimeString();
  el.textContent += `[${time}] ${msg}\n`;
  console.log(`[sample] ${msg}`);
}

function logResult(type, success) {
  const icon = success ? '✓' : '✗';
  const status = success ? '성공' : '실패';
  log(`${icon} ${type} 로드: ${status}`);
}

function handleClick() {
  const el = document.getElementById('click-result');
  el.textContent = '✓ JS 인터랙션 동작 확인!';
  el.style.color = '#34c759';
  log('✓ 버튼 클릭 이벤트 정상');
}

// window.top 접근 테스트 (cross-origin 에러 여부)
window.addEventListener('load', () => {
  log('main.js 실행 시작');

  try {
    const topHref = window.top.location.href;
    document.getElementById('top-result').textContent = '✓ window.top 접근 가능: ' + topHref;
    log('✓ window.top 접근 성공');
  } catch (e) {
    document.getElementById('top-result').textContent = '⚠ window.top 접근 차단: ' + e.message;
    log('⚠ window.top 접근 차단 (cross-origin): ' + e.message);
  }
});