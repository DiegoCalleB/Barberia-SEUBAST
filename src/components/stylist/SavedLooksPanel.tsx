import type { Dispatch, SetStateAction } from 'react';
import { Bookmark, Heart, Loader2, Scissors, Trash2, User } from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';

// Vista de «Mis Looks Guardados»: invitación a iniciar sesión si no
// hay usuario, estado de carga, colección vacía o la parrilla de
// looks guardados con su comparador «mantén para ver antes», el
// borrado y la reserva. El contenido interior del motion.div que la
// envuelve en AIStylist; la animación de pestaña se queda allí.
export interface SavedLooksPanelProps {
  user: FirebaseUser | null;
  savedLooks: any[];
  isLoadingSaved: boolean;
  compareLookId: string | null;
  setCompareLookId: Dispatch<SetStateAction<string | null>>;
  setShowSavedTab: Dispatch<SetStateAction<boolean>>;
  handleDeleteLook: (lookId: string) => Promise<void>;
  onBookStyle: (id: string, extraIds?: string[]) => void;
  onSignIn: () => void;
}

export function SavedLooksPanel(props: SavedLooksPanelProps) {
  const {
    user,
    savedLooks,
    isLoadingSaved,
    compareLookId,
    setCompareLookId,
    setShowSavedTab,
    handleDeleteLook,
    onBookStyle,
    onSignIn
  } = props;

  return (
    <>
      {!user ? (
        <div className="flex flex-col items-center justify-center text-center max-w-md mx-auto py-12">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-6">
            <Bookmark size={28} className="text-primary" />
          </div>
          <h3 className="serif-display text-2xl text-on-surface mb-3">Guarda tus Looks Favoritos</h3>
          <p className="text-on-surface-variant text-sm mb-8 leading-relaxed">
            Inicia sesión con tu cuenta de Google para guardar tus simulaciones y mostrárselas directamente a tu barbero en el sillón.
          </p>
          <button
            onClick={onSignIn}
            className="bg-primary text-on-primary px-8 py-4 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-all shadow-lg flex items-center gap-2"
          >
            <User size={16} />
            Iniciar Sesión con Google
          </button>
        </div>
      ) : isLoadingSaved ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <Loader2 size={40} className="text-primary animate-spin mb-4" />
          <p className="text-on-surface-variant text-sm font-label uppercase tracking-widest">Cargando tus looks...</p>
        </div>
      ) : savedLooks.length === 0 ? (
        <div className="flex flex-col items-center justify-center text-center max-w-md mx-auto py-12">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-6">
            <Heart size={28} className="text-primary/40" />
          </div>
          <h3 className="serif-display text-2xl text-on-surface mb-3">Tu colección está vacía</h3>
          <p className="text-on-surface-variant text-sm mb-8 leading-relaxed">
            Aún no has guardado ningún look. Pruébate diferentes estilos en el Espejo Virtual y pulsa el icono de corazón para coleccionarlos aquí.
          </p>
          <button
            onClick={() => setShowSavedTab(false)}
            className="bg-primary text-on-primary px-8 py-4 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-all shadow-lg"
          >
            Ir al Espejo Virtual
          </button>
        </div>
      ) : (
        <div>
          <div className="flex items-center justify-between mb-8 pb-4 border-b border-outline-variant/10">
            <div>
              <h3 className="serif-display text-2xl text-on-surface">Mis Looks Guardados</h3>
              <p className="text-on-surface-variant text-xs mt-1">
                Tus simulaciones listas para enseñar en la barbería o reservar cita.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-primary font-bold">
              {savedLooks.length} {savedLooks.length === 1 ? 'Look' : 'Looks'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {savedLooks.map((look) => (
              <div
                key={look.id}
                className="bg-surface border border-outline-variant/15 rounded-2xl overflow-hidden shadow-lg flex flex-col group relative"
              >
                <div className="relative aspect-[4/5] bg-black overflow-hidden">
                  <img
                    src={compareLookId === look.id ? look.originalImage : look.generatedImage}
                    alt={look.styleName}
                    className="w-full h-full object-cover transition-all duration-300"
                    referrerPolicy="no-referrer"
                  />

                  <div className="absolute top-4 left-4 bg-black/70 text-white px-3 py-1 rounded text-[10px] font-label uppercase tracking-wider border border-white/10">
                    {look.perspective === 'front' ? 'Frente' : look.perspective === 'side' ? 'Perfil' : 'Nuca'}
                  </div>

                  <button
                    onClick={() => handleDeleteLook(look.id)}
                    className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-black/70 text-white hover:text-red-400 flex items-center justify-center border border-white/10 transition-all z-20"
                    title="Eliminar Look"
                  >
                    <Trash2 size={14} />
                  </button>

                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10">
                    <button
                      onPointerDown={() => setCompareLookId(look.id)}
                      onPointerUp={() => setCompareLookId(null)}
                      onPointerLeave={() => setCompareLookId(null)}
                      className="bg-black/80 text-white text-[10px] font-label uppercase tracking-wider px-4 py-2 rounded-lg border border-white/20 hover:border-primary transition-all shadow-xl whitespace-nowrap"
                    >
                      {compareLookId === look.id ? 'Viendo Original' : 'Mantén para ver Antes'}
                    </button>
                  </div>
                </div>

                <div className="p-5 flex-grow flex flex-col justify-between">
                  <div>
                    <h4 className="serif-display text-lg text-on-surface mb-1">{look.styleName}</h4>
                    <p className="text-on-surface-variant text-xs mb-4">
                      {look.category === 'both' ? 'Pelo + Barba' : look.category === 'hair' ? 'Corte de Pelo' : 'Arreglo de Barba'}
                    </p>
                  </div>

                  <button
                    data-custom-booking
                    onClick={() => onBookStyle(look.styleId)}
                    className="w-full bg-primary text-on-primary py-3 rounded-xl font-label uppercase text-xs tracking-widest font-bold hover:bg-primary/90 transition-all flex items-center justify-center gap-2 shadow-md"
                  >
                    <Scissors size={14} />
                    Reservar este Estilo
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
