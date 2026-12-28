/**
 * Um valor por atlas, calculado na primeira vez: os atlas não mudam, e a
 * câmera e a escolha não podem refazer as contas deles.
 */
export function perAtlas<Atlas extends object, Value>(
  make: (atlas: Atlas) => Value,
): (atlas: Atlas) => Value {
  const known = new WeakMap<Atlas, { value: Value }>();
  return atlas => {
    let entry = known.get(atlas);
    if (!entry) known.set(atlas, (entry = { value: make(atlas) }));
    return entry.value;
  };
}

/** O mesmo, com um valor por andar (ou outra chave). */
export function perAtlasAnd<Atlas extends object, Key, Value>(
  make: (atlas: Atlas, key: Key) => Value,
): (atlas: Atlas, key: Key) => Value {
  const known = perAtlas((_: Atlas) => new Map<Key, Value>());
  return (atlas, key) => {
    const values = known(atlas);
    if (!values.has(key)) values.set(key, make(atlas, key));
    return values.get(key)!;
  };
}
