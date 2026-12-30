import { ModalFrame } from '@/components/ui/Modal';
import { GAME_IDS, gameIdProblem, gameAccountError } from '@/lib/gameIds';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Gamepad2, Plus, Pencil, Trash2, X, Check, Loader2,
  ArrowLeft, AlertTriangle, Link2, Search, Building2
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useLinkedAccounts, LEGACY_PLATFORMS, type LegacyPlatformKey } from '@/hooks/useLinkedAccounts';
import { PlatformLogoCircle } from '@/components/ui/PlatformLogos';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';
import EmptyState from '@/components/ui/EmptyState';
import PartnerAccounts from '@/components/PartnerAccounts';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';

const ALL_PLATFORMS = Object.keys(GAME_IDS) as LegacyPlatformKey[]; // the only ones the database takes

export default function MyAccounts() {
  usePageTitle('My Accounts');
  const navigate = useNavigate();
  const { showToast } = useToastStore();
  
  const {
    linkedAccounts, linkedPlatforms, isLoading: isLoadingLinked,
    linkAccount, isLinking,
    unlinkAccount, isUnlinking,
    updateAccount, isUpdating,
  } = useLinkedAccounts();

  const [searchQuery, setSearchQuery] = useState('');

  // Link sheet state
  const [showLinkSheet, setShowLinkSheet] = useState(false);
  const [linkStep, setLinkStep] = useState<'select' | 'username'>('select');
  const [selectedPlatformId, setSelectedPlatformId] = useState<LegacyPlatformKey | null>(null);
  const [usernameInput, setUsernameInput] = useState('');

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editUsername, setEditUsername] = useState('');

  // Remove confirmation
  const [removingId, setRemovingId] = useState<string | null>(null);

  // Filter available platforms not yet linked, matching category/search
  const filteredPlatforms = ALL_PLATFORMS.filter(pKey => {
    if (linkedPlatforms.has(pKey)) return false;
    const info = LEGACY_PLATFORMS[pKey];
    if (!info) return false;
    
    // Search match
    const searchMatches = info.label.toLowerCase().includes(searchQuery.toLowerCase());
    
    return searchMatches;
  });

  // Render linked accounts filtered by search
  const filteredLinkedAccounts = linkedAccounts.filter(a => {
    const info = LEGACY_PLATFORMS[a.platform];
    const name = info?.label || a.platform;
    return name.toLowerCase().includes(searchQuery.toLowerCase()) || 
           a.platform_username.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const isLoading = isLoadingLinked;

  const resetLinkState = () => {
    setLinkStep('select');
    setSelectedPlatformId(null);
    setUsernameInput('');
  };

  const handleLink = async () => {
    if (!selectedPlatformId || !usernameInput.trim()) return;
    try {
      await linkAccount({
        platform: selectedPlatformId,
        username: usernameInput,
        displayName: LEGACY_PLATFORMS[selectedPlatformId].label
      });
      showToast('Game ID added', 'success');
      setShowLinkSheet(false);
      resetLinkState();
    } catch (err: any) {
      showToast(gameAccountError(err), 'danger');
    }
  };

  const handleUpdate = async () => {
    if (!editingId || !editUsername.trim()) return;
    try {
      await updateAccount({ accountId: editingId, username: editUsername });
      showToast('Username updated successfully!', 'success');
      setEditingId(null);
    } catch (err: any) {
      showToast(err.message || 'Failed to update username', 'danger');
    }
  };

  const handleUnlink = async (id: string) => {
    try {
      await unlinkAccount(id);
      showToast('Account unlinked.', 'success');
      setRemovingId(null);
    } catch (err: any) {
      showToast(err.message || 'Failed to unlink account', 'danger');
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-bg-primary flex items-center justify-center">
        <Loader2 size={32} className="text-accent-primary animate-spin" />
      </div>
    );
  }

  const activePlatformInfo = selectedPlatformId ? LEGACY_PLATFORMS[selectedPlatformId] : null;

  return (
    <div className="min-h-screen bg-bg-primary pb-24">
      {/* Header */}
      <div className="sticky top-0 z-40 bg-bg-primary/80 backdrop-blur-lg border-b border-glass-border px-4 py-4 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button aria-label="Back"
              onClick={() => navigate(-1)}
              className="w-10 h-10 flex items-center justify-center rounded-full bg-bg-secondary text-text-primary hover:bg-glass-bg transition-colors"
            >
              <ArrowLeft size={20} />
            </button>
            <div>
              <h1 className="text-xl font-bold">My Accounts</h1>
              <p className="text-xs text-text-secondary">Where you watch, play and shop</p>
            </div>
          </div>
          <Button
            onClick={() => {
              resetLinkState();
              setShowLinkSheet(true);
            }}
            className="px-3.5"
          >
            <Plus size={16} /> Add game ID
          </Button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <Input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search accounts or platforms..."
            className="ps-9 pe-4"
          />
        </div>
      </div>

      <div className="p-4 space-y-4">
        <section className="space-y-3">
          <div><h2 className="font-bold">Partners</h2><p className="text-xs text-text-secondary mt-0.5">Sign in at the partner once. Nothing to type, and your player ID comes with it.</p></div>
          <PartnerAccounts search={searchQuery} />
        </section>
        <div className="pt-3"><h2 className="font-bold">Game IDs</h2><p className="text-xs text-text-secondary mt-0.5">For games on platforms without sign-in. The game confirms your ID the first time you play.</p></div>

        {/* Accounts List */}
        {filteredLinkedAccounts.length === 0 ? (
          <EmptyState
            icon={<Gamepad2 size={32} />}
            title="No game IDs" of="gaming_accounts"
            message={searchQuery ? 'No game ID with this name.' : 'Playing on Steam, PlayStation, Xbox or another platform? Add your ID there.'}
            action={!searchQuery ? { label: 'Add game ID', onClick: () => setShowLinkSheet(true) } : undefined}
          />
        ) : (
          <div className="space-y-3">
            {filteredLinkedAccounts.map(account => {
              const info = LEGACY_PLATFORMS[account.platform as LegacyPlatformKey];
              const pName = info?.label || account.platform;
              const isEditing = editingId === account.id;

              return (
                <motion.div
                  key={account.id}
                  layout
                  className="glass border border-glass-border rounded-2xl p-4 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 border border-glass-border overflow-hidden bg-bg-primary">
                        <PlatformLogoCircle platform={account.platform as any} size={28} iconSize={14} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-bold text-base text-text-primary">{pName}</p>
                          {account.verified && <span className="inline-flex items-center gap-1 text-xs font-bold text-accent-primary bg-accent-primary/10 px-2 py-0.5 rounded-full" title="A game has reported this ID"><Check size={10} /> Confirmed</span>}
                        </div>
                        <p className="text-xs text-text-secondary">{info?.category || 'Service'}</p>
                      </div>
                    </div>
                    
                  </div>

                  <div className="bg-bg-secondary rounded-xl p-3 flex items-center justify-between group">
                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-2">
                        <Input
                          type="text"
                          value={editUsername}
                          onChange={e => setEditUsername(e.target.value)}
                          className="flex-1"
                          autoFocus
                          placeholder="Username"
                        />
                        <button aria-label="Copy"
                          onClick={handleUpdate}
                          disabled={isUpdating || !editUsername.trim() || !!gameIdProblem(account.platform, editUsername) || editUsername === account.platform_username}
                          className="w-8 h-8 rounded-lg bg-accent-primary text-primary-foreground flex items-center justify-center disabled:opacity-50"
                        >
                          {isUpdating ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                        </button>
                        <button aria-label="Close"
                          onClick={() => setEditingId(null)}
                          className="w-8 h-8 rounded-lg bg-glass-bg flex items-center justify-center text-text-secondary"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-0.5">Username</span>
                          <span className="text-sm font-semibold text-text-primary">{account.platform_username}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              setEditingId(account.id);
                              setEditUsername(account.platform_username);
                            }}
                            className="touch w-8 h-8 rounded-lg hover:bg-glass-bg flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors"
                            title="Edit"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => setRemovingId(account.id)}
                            className="touch w-8 h-8 rounded-lg hover:bg-red-500/10 flex items-center justify-center text-text-secondary hover:text-red-500 transition-colors"
                            title="Unlink"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Remove Confirmation Modal */}
      <AnimatePresence>
        {removingId && (
          <ModalFrame onClose={() => setRemovingId(null)} position="center" backdropCloses={false} className="w-full max-w-sm glass rounded-2xl border border-glass-border p-6 flex flex-col items-center text-center shadow-2xl overflow-y-auto max-h-[92dvh]">
              <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mb-4">
                <AlertTriangle size={32} className="text-red-500" />
              </div>
              <h3 className="text-lg font-bold mb-2">Unlink Account?</h3>
              <p className="text-sm text-text-secondary leading-relaxed mb-6">
                You will lose access to any active campaigns requiring this platform account.
              </p>
              <div className="flex gap-3 w-full">
                <Button
                  onClick={() => setRemovingId(null)}
                  disabled={isUnlinking}
                  variant="secondary" className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => handleUnlink(removingId)}
                  disabled={isUnlinking}
                  variant="danger" className="flex-1"
                >
                  {isUnlinking ? <Loader2 size={16} className="animate-spin" /> : 'Unlink'}
                </Button>
              </div>
            </ModalFrame>
        )}
      </AnimatePresence>

      {/* Link Account Bottom Sheet */}
      <AnimatePresence>
        {showLinkSheet && (
          <ModalFrame onClose={() => { if (isLinking) return; resetLinkState(); setShowLinkSheet(false); }} position="bottom" className="w-full max-w-md glass rounded-t-[24px] border-t border-glass-border flex flex-col max-h-[85vh]">
              <div className="p-5 border-b border-glass-border/50 flex justify-between items-center bg-bg-primary/50 rounded-t-[24px]">
                <h3 className="font-bold text-lg">Add game ID</h3>
                <button aria-label="Close" onClick={() => setShowLinkSheet(false)} disabled={isLinking} className="p-1.5 bg-bg-secondary rounded-full disabled:opacity-50">
                  <X size={16} />
                </button>
              </div>

              <div className="p-5 space-y-6 overflow-y-auto flex-1">
                {linkStep === 'select' && (
                  <div>
                    <div className="relative mb-6">
                      <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-text-secondary" />
                      <Input
                        placeholder="Search platforms..."
                        className="ps-9 pe-4"
                        onChange={e => setSearchQuery(e.target.value)}
                      />
                    </div>
                    
                    <p className="text-xs font-black text-text-secondary uppercase tracking-wider mb-3">Select Platform</p>
                    
                    {filteredPlatforms.length === 0 ? (
                      <div className="text-center py-10 px-4 bg-accent-primary/5 border border-accent-primary/20 rounded-xl">
                        <Building2 size={32} className="mx-auto text-accent-primary mb-3" />
                        <p className="text-sm font-bold text-text-primary mb-1">Service Not Found</p>
                        <p className="text-xs text-text-secondary leading-relaxed">
                          No matching platforms found.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {filteredPlatforms.map(pKey => {
                          const info = LEGACY_PLATFORMS[pKey];
                          return (
                            <button
                              key={pKey}
                              onClick={() => {
                                setSelectedPlatformId(pKey);
                                setLinkStep('username');
                              }}
                              className="w-full flex items-center gap-4 p-4 rounded-xl border border-glass-border glass hover:bg-glass-bg transition-all text-start group"
                            >
                              <div className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 border border-glass-border overflow-hidden bg-bg-primary group-hover:scale-105 transition-transform">
                                <PlatformLogoCircle platform={pKey} size={28} iconSize={14} />
                              </div>
                              <div className="flex-1">
                                <p className="font-bold text-base text-text-primary">{info.label}</p>
                                <p className="text-xs text-text-secondary mt-0.5">{info.category}</p>
                              </div>
                              <Plus size={18} className="text-text-secondary group-hover:text-accent-primary transition-colors" />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {linkStep === 'username' && activePlatformInfo && (
                  <div className="space-y-4">
                    <button
                      onClick={() => setLinkStep('select')}
                      className="text-xs font-bold text-accent-primary flex items-center gap-1 hover:underline"
                    >
                      <ArrowLeft size={12} /> Back to platforms
                    </button>

                    <div className="space-y-2">
                      <p className="text-sm font-bold text-text-primary">Your {activePlatformInfo.label} ID</p>
                      <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">
                        Use the ID you really play with. It is confirmed when the game reports you.
                      </p>
                    </div>

                    <div className="flex items-center gap-4 p-4 bg-bg-secondary border border-glass-border rounded-xl">
                      <div className="w-12 h-12 rounded-full border border-glass-border flex items-center justify-center shrink-0 overflow-hidden bg-bg-primary">
                        <PlatformLogoCircle platform={selectedPlatformId!} size={28} iconSize={14} />
                      </div>
                      <div>
                        <p className="font-bold text-base">{activePlatformInfo.label}</p>
                        <p className="text-xs text-text-secondary">{activePlatformInfo.category}</p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="gaming-accounts" className="field-label">{GAME_IDS[selectedPlatformId!]?.label ?? 'Username or ID'}</label>
                      <Input id="gaming-accounts"
                        type="text"
                        value={usernameInput}
                        onChange={e => setUsernameInput(e.target.value)}
                        placeholder={GAME_IDS[selectedPlatformId!]?.example ?? `Enter ${activePlatformInfo.label} username`}
                        autoFocus
                      />
                      <p className={`text-xs ${gameIdProblem(selectedPlatformId!, usernameInput) ? 'text-red-500' : 'text-text-secondary'}`}>{GAME_IDS[selectedPlatformId!]?.help}</p>
                    </div>
                  </div>
                )}
              </div>

              {linkStep === 'username' && (
                <div className="p-5 border-t border-glass-border/50 bg-bg-primary/50">
                  <Button
                    onClick={handleLink}
                    disabled={isLinking || !usernameInput.trim() || !!gameIdProblem(selectedPlatformId!, usernameInput)}
                    className="w-full"
                  >
                    {isLinking ? <Loader2 size={16} className="animate-spin" /> : <Link2 size={16} />}
                    Add ID
                  </Button>
                </div>
              )}
            </ModalFrame>
        )}
      </AnimatePresence>

    </div>
  );
}
