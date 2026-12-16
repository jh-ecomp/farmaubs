/** [AC-MOB-03]: Duas letras do nome, para o botão da conta no topo. */
export function iniciaisUsuario(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "";
  const primeira = partes[0] ?? "";
  if (partes.length === 1) return primeira.slice(0, 2).toUpperCase();
  const ultima = partes[partes.length - 1] ?? "";
  return `${primeira.slice(0, 1)}${ultima.slice(0, 1)}`.toUpperCase();
}
