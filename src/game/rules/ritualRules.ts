export function getRitualStageInfo(progress: number): [number, string] {
  if (progress < 25) return [1, 'Тревожные слухи'];
  if (progress < 50) return [2, 'Запах гари по ночам'];
  if (progress < 75) return [3, 'Смута и подлоги'];
  return [4, 'Канун Первого Хлеба'];
}
