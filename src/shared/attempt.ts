/**
 * Roda uma ação e entrega a falha a `onError`, cujo valor vira a resposta.
 *
 * Nos componentes e hooks, use isto no lugar de `try`: o React Compiler 1.0
 * não compila `try/finally` nem condições dentro de um `try`, e uma função
 * assim, mesmo num toque, deixa o componente inteiro sem memoização. O que ia
 * no `finally` vai no `.finally()` da promessa.
 */
export async function attempt<T, E>(
  action: () => Promise<T>,
  onError: (error: unknown) => E | Promise<E>,
): Promise<T | E> {
  try {
    return await action();
  } catch (error) {
    return await onError(error);
  }
}
