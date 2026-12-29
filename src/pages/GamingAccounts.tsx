import { ModalFrame } from '@/components/ui/Modal';
import { GAME_IDS, gameIdProblem, gameAccountError } from '@/lib/gameIds';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Gamepad2, Plus, Pencil, Trash2, X, Check, Loader2,
  ArrowLeft, AlertTriangle, Link2, Search, ShieldCheck,   Building2
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useLinkedAccounts, LEGACY_PLATFORMS, type LegacyPlatformKey } from '@/hooks/useLinkedAccounts';
import { SERVICE_CATEGORIES, type ServiceCategory } from '@/lib/platformConstants';
import { PlatformLogoCircle } from '@/components/ui/PlatformLogos';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';
import EmptyState from '@/components/ui/EmptyState';

// Generic OAuth simulation config

const ALL_PLATFORMS = Object.keys(LEGACY_PLATFORMS) as LegacyPlatformKey[];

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

  // Category filter
  const [activeCategory, setActiveCategory] = useState<ServiceCategory>('All');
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
    
    // Category match
    const categoryMatches = activeCategory === 'All' || info.category === activeCategory;
    
    // Search match
    const searchMatches = info.label.toLowerCase().includes(searchQuery.toLowerCase());
    
    return categoryMatches && searchMatches;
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
      showToast('Account linked successfully!', 'success');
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
              <p className="text-xs text-text-secondary">Add your usernames on other platforms</p>
            </div>
          </div>
          <button
            onClick={() => {
              resetLinkState();
              setShowLinkSheet(true);
            }}
            className="flex items-center gap-1.5 px-3 py-2 bg-accent-primary text-primary-foreground text-sm font-bold rounded-xl shadow-lg shadow-accent-primary/20 active:scale-[0.98] transition-transform"
          >
            <Plus size={16} /> Link
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search accounts or platforms..."
            className="w-full bg-bg-secondary border border-glass-border rounded-xl pl-9 pr-4 py-3 text-sm focus:outline-none focus:border-accent-primary transition-colors"
          />
        </div>

        {/* Categories */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4">
          {SERVICE_CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`whitespace-nowrap px-4 py-2 rounded-full text-xs font-bold transition-all ${activeCategory === cat
                ? 'bg-accent-primary text-primary-foreground shadow-lg shadow-accent-primary/20'
                : 'bg-bg-secondary text-text-secondary border border-glass-border hover:bg-glass-bg'
                }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Status Banner */}
        <div className="flex items-center justify-between bg-bg-secondary border border-glass-border rounded-2xl p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-green-500/10 flex items-center justify-center">
              <ShieldCheck size={20} className="text-green-500" />
            </div>
            <div>
              <p className="text-xs text-text-secondary font-bold uppercase tracking-wider">Linked</p>
              <p className="font-black text-lg">{linkedAccounts.length}</p>
            </div>
          </div>
          <div className="w-px h-10 bg-glass-border" />
        </div>

        {/* Accounts List */}
        {filteredLinkedAccounts.length === 0 ? (
          <EmptyState
            icon={<Gamepad2 size={32} />}
            title="No accounts found"
            message={searchQuery || activeCategory !== 'All'
              ? "Try adjusting your filters or search."
              : "Link your platform accounts to join campaigns and earn NRT."}
            action={!searchQuery && activeCategory === 'All' ? { label: 'Link Account', onClick: () => setShowLinkSheet(true) } : undefined}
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
                          {account.verified && <span className="inline-flex items-center gap-1 text-[10px] font-bold text-accent-primary bg-accent-primary/10 px-2 py-0.5 rounded-full" title="A game has reported this ID"><Check size={10} /> Confirmed</span>}
                        </div>
                        <p className="text-xs text-text-secondary">{info?.category || 'Service'}</p>
                      </div>
                    </div>
                    
                  </div>

                  <div className="bg-bg-secondary rounded-xl p-3 flex items-center justify-between group">
                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-2">
                        <input
                          type="text"
                          value={editUsername}
                          onChange={e => setEditUsername(e.target.value)}
                          className="flex-1 bg-bg-primary border border-accent-primary rounded-lg px-3 py-1.5 text-sm focus:outline-none"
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
                          <span className="text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-0.5">Username</span>
                          <span className="text-sm font-semibold text-text-primary">{account.platform_username}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              setEditingId(account.id);
                              setEditUsername(account.platform_username);
                            }}
                            className="w-8 h-8 rounded-lg hover:bg-glass-bg flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors"
                            title="Edit"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => setRemovingId(account.id)}
                            className="w-8 h-8 rounded-lg hover:bg-red-500/10 flex items-center justify-center text-text-secondary hover:text-red-500 transition-colors"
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
                <button
                  onClick={() => setRemovingId(null)}
                  disabled={isUnlinking}
                  className="flex-1 py-3 bg-bg-secondary text-text-primary font-bold rounded-xl border border-glass-border"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleUnlink(removingId)}
                  disabled={isUnlinking}
                  className="flex-1 py-3 bg-red-500 text-white font-bold rounded-xl shadow-lg shadow-red-500/20 flex items-center justify-center gap-2"
                >
                  {isUnlinking ? <Loader2 size={16} className="animate-spin" /> : 'Unlink'}
                </button>
              </div>
            </ModalFrame>
        )}
      </AnimatePresence>

      {/* Link Account Bottom Sheet */}
      <AnimatePresence>
        {showLinkSheet && (
          <ModalFrame onClose={() => { if (isLinking) return; resetLinkState(); setShowLinkSheet(false); }} position="bottom" className="w-full max-w-md glass rounded-t-[24px] border-t border-glass-border flex flex-col max-h-[85vh]">
              <div className="p-5 border-b border-glass-border/50 flex justify-between items-center bg-bg-primary/50 rounded-t-[24px]">
                <h3 className="font-bold text-lg">Connect Account</h3>
                <button aria-label="Close" onClick={() => setShowLinkSheet(false)} disabled={isLinking} className="p-1.5 bg-bg-secondary rounded-full disabled:opacity-50">
                  <X size={16} />
                </button>
              </div>

              <div className="p-5 space-y-6 overflow-y-auto flex-1">
                {linkStep === 'select' && (
                  <div>
                    <div className="relative mb-6">
                      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
                      <input
                        placeholder="Search platforms..."
                        className="w-full bg-bg-secondary border border-glass-border rounded-xl pl-9 pr-4 py-2 text-sm focus:outline-none focus:border-accent-primary"
                        onChange={e => setSearchQuery(e.target.value)}
                      />
                    </div>
                    
                    <p className="text-[10px] font-black text-text-secondary uppercase tracking-wider mb-3">Select Platform</p>
                    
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
                              className="w-full flex items-center gap-4 p-4 rounded-xl border border-glass-border glass hover:bg-glass-bg transition-all text-left group"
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
                      <p className="text-sm font-bold text-text-primary">Connect {activePlatformInfo.label}</p>
                      <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">
                        Link & verify your {activePlatformInfo.label} account to enable automated reward tracking.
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
                      <label className="text-[10px] font-black text-text-secondary uppercase tracking-wider">{GAME_IDS[selectedPlatformId!]?.label ?? 'Username or ID'}</label>
                      <input
                        type="text"
                        value={usernameInput}
                        onChange={e => setUsernameInput(e.target.value)}
                        placeholder={GAME_IDS[selectedPlatformId!]?.example ?? `Enter ${activePlatformInfo.label} username`}
                        className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-accent-primary transition-colors"
                        autoFocus
                      />
                      <p className={`text-xs ${gameIdProblem(selectedPlatformId!, usernameInput) ? 'text-red-500' : 'text-text-secondary'}`}>{GAME_IDS[selectedPlatformId!]?.help}</p>
                    </div>
                  </div>
                )}
              </div>

              {linkStep === 'username' && (
                <div className="p-5 border-t border-glass-border/50 bg-bg-primary/50">
                  <button
                    onClick={handleLink}
                    disabled={isLinking || !usernameInput.trim() || !!gameIdProblem(selectedPlatformId!, usernameInput)}
                    className="w-full py-3.5 bg-accent-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-accent-primary/20 flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98] transition-transform"
                  >
                    {isLinking ? <Loader2 size={16} className="animate-spin" /> : <Link2 size={16} />}
                    Link Account
                  </button>
                </div>
              )}
            </ModalFrame>
        )}
      </AnimatePresence>

    </div>
  );
}
