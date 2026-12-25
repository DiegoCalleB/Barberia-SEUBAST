import { useEffect, useState } from 'react';
import { useAuth } from '../../lib/useAuth';
import { fetchSavedLooks, deleteSavedLook } from '../../lib/savedLooks';

// Estado y operaciones de los looks guardados en la nube: sesión
// (useAuth, con Firebase perezoso), la lista de guardados, su carga
// al entrar el usuario y el borrado. La nube se toca solo a través
// de src/lib/savedLooks.ts, que carga Firebase bajo demanda; este
// hook no importa ningún SDK.
//
// Antes todo esto vivía dentro de AIStylist; el comportamiento es
// el mismo (los errores de lectura se ignoran, los de borrado se
// reportan y se relanzan desde la capa de acceso).
export function useSavedLooks() {
  const { user } = useAuth();
  const [savedLooks, setSavedLooks] = useState<any[]>([]);
  const [isSavingLook, setIsSavingLook] = useState(false);
  const [isLoadingSaved, setIsLoadingSaved] = useState(false);
  const [showSavedTab, setShowSavedTab] = useState(false);
  const [compareLookId, setCompareLookId] = useState<string | null>(null);

  // Fetch saved looks from Firestore
  useEffect(() => {
    if (!user) {
      setSavedLooks([]);
      return;
    }
    let cancelled = false;
    setIsLoadingSaved(true);
    fetchSavedLooks(user.uid)
      .then(looks => {
        if (!cancelled) setSavedLooks(looks);
      })
      .catch(() => {
        // ignore fetch error
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSaved(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleDeleteLook = async (lookId: string) => {
    await deleteSavedLook(lookId);
    setSavedLooks(prev => prev.filter(look => look.id !== lookId));
  };

  return {
    user,
    savedLooks,
    setSavedLooks,
    isSavingLook,
    setIsSavingLook,
    isLoadingSaved,
    showSavedTab,
    setShowSavedTab,
    compareLookId,
    setCompareLookId,
    handleDeleteLook
  };
}
