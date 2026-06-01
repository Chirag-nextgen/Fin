'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTheme } from 'next-themes';
import { useAuthStore } from '@/lib/store/useAuthStore';
import { useAccountStore } from '@/lib/store/useAccountStore';
import { getAccounts, resetAccount, createAccount } from '@/lib/api/accounts';
import { cn } from '@/lib/utils/cn';
import toast from 'react-hot-toast';
import {
  Sun, Moon, AlertTriangle, Plus, User, Bell, Shield, CreditCard, Palette,
} from 'lucide-react';
import { Card, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import type { VirtualAccount } from '@fin/shared';

type SettingsSection = 'profile' | 'appearance' | 'account' | 'notifications' | 'security';

const SECTIONS: { id: SettingsSection; label: string; icon: React.ElementType }[] = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'account', label: 'Trading Account', icon: CreditCard },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Security', icon: Shield },
];

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { user } = useAuthStore();
  const { activeAccountId, setActiveAccount } = useAccountStore();
  const qc = useQueryClient();

  const [activeSection, setActiveSection] = useState<SettingsSection>('profile');
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showNewAccount, setShowNewAccount] = useState(false);
  const [newAccountName, setNewAccountName] = useState('');
  const [newAccountBalance, setNewAccountBalance] = useState('100000');
  const [newAccountCurrency, setNewAccountCurrency] = useState('USD');
  const [notifications, setNotifications] = useState({
    orderFills: true,
    priceAlerts: true,
    dailySummary: false,
    aiInsights: true,
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts'],
    queryFn: getAccounts,
    staleTime: 60_000,
  });

  const accs = accounts as VirtualAccount[];
  const account = accs.find((a) => a.id === activeAccountId) ?? accs[0];

  const resetMutation = useMutation({
    mutationFn: () => resetAccount(account.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['accounts'] });
      qc.invalidateQueries({ queryKey: ['positions'] });
      qc.invalidateQueries({ queryKey: ['orders'] });
      setShowResetConfirm(false);
      toast.success('Account reset to starting balance');
    },
    onError: () => toast.error('Failed to reset account'),
  });

  const createAccountMutation = useMutation({
    mutationFn: () =>
      createAccount({
        name: newAccountName.trim(),
        currency: newAccountCurrency,
        initialBalance: newAccountBalance,
      }),
    onSuccess: (newAcc) => {
      qc.invalidateQueries({ queryKey: ['accounts'] });
      setActiveAccount(newAcc.id);
      setShowNewAccount(false);
      setNewAccountName('');
      toast.success(`Account "${newAcc.name}" created`);
    },
    onError: () => toast.error('Failed to create account'),
  });

  const fmt = (v: string) =>
    `$${parseFloat(v || '0').toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-gray-100">Settings</h1>
        <p className="text-gray-400 text-sm mt-0.5">Manage your account and preferences</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        {/* Sidebar nav */}
        <Card padding="sm" className="lg:col-span-1 h-fit">
          <nav className="space-y-1">
            {SECTIONS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveSection(id)}
                className={cn(
                  'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                  activeSection === id
                    ? 'bg-emerald-500/10 text-emerald-400'
                    : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </button>
            ))}
          </nav>
        </Card>

        {/* Content */}
        <div className="lg:col-span-3 space-y-5">
          {/* Profile */}
          {activeSection === 'profile' && (
            <Card header={<CardTitle>Profile Information</CardTitle>} padding="md">
              <div className="flex items-center gap-4 mb-6">
                <div className="w-16 h-16 rounded-full bg-emerald-500/10 flex items-center justify-center text-2xl font-bold text-emerald-400">
                  {user?.name?.charAt(0) ?? 'U'}
                </div>
                <div>
                  <p className="text-base font-semibold text-gray-100">{user?.name}</p>
                  <p className="text-sm text-gray-400">{user?.email}</p>
                  <Badge variant="success" size="sm" className="mt-1">Active</Badge>
                </div>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-gray-300 block mb-1.5">Display Name</label>
                  <div className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-gray-300 text-sm">
                    {user?.name}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-300 block mb-1.5">Email</label>
                  <div className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-gray-400 text-sm">
                    {user?.email}
                  </div>
                  <p className="text-xs text-gray-500 mt-1">Email cannot be changed</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-300 block mb-1.5">Member Since</label>
                  <div className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-gray-400 text-sm">
                    {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* Appearance */}
          {activeSection === 'appearance' && (
            <Card header={<CardTitle>Appearance</CardTitle>} padding="md">
              <div>
                <p className="text-sm text-gray-400 mb-3">Color Theme</p>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { value: 'dark', label: 'Dark Mode', icon: Moon, desc: 'Easy on the eyes' },
                    { value: 'light', label: 'Light Mode', icon: Sun, desc: 'High contrast' },
                  ].map(({ value, label, icon: Icon, desc }) => (
                    <button
                      key={value}
                      onClick={() => setTheme(value)}
                      className={cn(
                        'flex items-center gap-3 p-4 rounded-xl border text-left transition-all',
                        theme === value
                          ? 'border-emerald-500 bg-emerald-500/10'
                          : 'border-gray-700 hover:border-gray-600 bg-gray-800/50'
                      )}
                    >
                      <div className={cn(
                        'w-9 h-9 rounded-lg flex items-center justify-center',
                        theme === value ? 'bg-emerald-500/20' : 'bg-gray-700'
                      )}>
                        <Icon className={cn('h-5 w-5', theme === value ? 'text-emerald-400' : 'text-gray-400')} />
                      </div>
                      <div>
                        <p className={cn('text-sm font-medium', theme === value ? 'text-emerald-400' : 'text-gray-200')}>
                          {label}
                        </p>
                        <p className="text-xs text-gray-500">{desc}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </Card>
          )}

          {/* Trading Account */}
          {activeSection === 'account' && (
            <div className="space-y-4">
              {/* Account list */}
              <Card header={
                <div className="flex items-center justify-between w-full">
                  <CardTitle>Virtual Accounts</CardTitle>
                  <Button
                    variant="primary"
                    size="xs"
                    icon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => setShowNewAccount(true)}
                  >
                    New Account
                  </Button>
                </div>
              } padding="none">
                {accs.map((acc) => (
                  <div
                    key={acc.id}
                    className={cn(
                      'flex items-center justify-between px-4 py-4 border-b border-gray-800/50 last:border-0',
                      acc.id === activeAccountId && 'bg-emerald-500/5'
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        'w-9 h-9 rounded-lg flex items-center justify-center',
                        acc.id === activeAccountId ? 'bg-emerald-500/20' : 'bg-gray-800'
                      )}>
                        <CreditCard className={cn('h-4 w-4', acc.id === activeAccountId ? 'text-emerald-400' : 'text-gray-500')} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-gray-100">{acc.name}</p>
                          {acc.id === activeAccountId && (
                            <Badge variant="success" size="sm">Active</Badge>
                          )}
                        </div>
                        <p className="text-xs text-gray-500">{acc.currency}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-emerald-400 tabular-nums">
                        {fmt(acc.cashBalance)}
                      </p>
                      <p className="text-xs text-gray-500">Cash Balance</p>
                    </div>
                  </div>
                ))}
              </Card>

              {/* Account details */}
              {account && (
                <Card header={<CardTitle>Account Details — {account.name}</CardTitle>} padding="md">
                  <div className="grid grid-cols-2 gap-3 mb-6">
                    {[
                      { label: 'Total Value', value: fmt(account.totalValue), color: 'text-gray-100' },
                      { label: 'Cash Balance', value: fmt(account.cashBalance), color: 'text-emerald-400' },
                      { label: 'Day P&L', value: `${parseFloat(account.dayPnl) >= 0 ? '+' : ''}${fmt(account.dayPnl)}`, color: parseFloat(account.dayPnl) >= 0 ? 'text-emerald-400' : 'text-red-400' },
                      { label: 'Total Return', value: `${parseFloat(account.totalReturn) >= 0 ? '+' : ''}${fmt(account.totalReturn)}`, color: parseFloat(account.totalReturn) >= 0 ? 'text-emerald-400' : 'text-red-400' },
                    ].map(({ label, value, color }) => (
                      <div key={label} className="bg-gray-800 rounded-xl p-3">
                        <p className="text-xs text-gray-500 mb-1">{label}</p>
                        <p className={cn('text-sm font-semibold tabular-nums', color)}>{value}</p>
                      </div>
                    ))}
                  </div>

                  {!showResetConfirm ? (
                    <Button
                      variant="danger"
                      size="sm"
                      icon={<AlertTriangle className="h-4 w-4" />}
                      onClick={() => setShowResetConfirm(true)}
                    >
                      Reset Account to Starting Balance
                    </Button>
                  ) : (
                    <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl">
                      <p className="text-red-300 text-sm font-semibold mb-1">Confirm Account Reset</p>
                      <p className="text-red-400/70 text-xs mb-4 leading-relaxed">
                        This will close all positions, cancel all open orders, and restore your cash balance.
                        All trading history will remain visible but P&L will be reset. This action cannot be undone.
                      </p>
                      <div className="flex gap-3">
                        <Button
                          variant="danger"
                          size="sm"
                          loading={resetMutation.isPending}
                          onClick={() => resetMutation.mutate()}
                        >
                          Yes, Reset Account
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowResetConfirm(false)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}
                </Card>
              )}
            </div>
          )}

          {/* Notifications */}
          {activeSection === 'notifications' && (
            <Card header={<CardTitle>Notification Preferences</CardTitle>} padding="md">
              <div className="space-y-4">
                {[
                  { key: 'orderFills', label: 'Order Fills', desc: 'Get notified when your orders are filled' },
                  { key: 'priceAlerts', label: 'Price Alerts', desc: 'Notify when price targets are hit' },
                  { key: 'dailySummary', label: 'Daily Summary', desc: 'End-of-day portfolio summary' },
                  { key: 'aiInsights', label: 'AI Insights', desc: 'Market insights from Fin AI' },
                ].map(({ key, label, desc }) => (
                  <div key={key} className="flex items-center justify-between py-3 border-b border-gray-800/50 last:border-0">
                    <div>
                      <p className="text-sm font-medium text-gray-200">{label}</p>
                      <p className="text-xs text-gray-500">{desc}</p>
                    </div>
                    <button
                      onClick={() => setNotifications((n) => ({ ...n, [key]: !n[key as keyof typeof n] }))}
                      className={cn(
                        'relative w-10 h-5 rounded-full transition-colors',
                        notifications[key as keyof typeof notifications]
                          ? 'bg-emerald-500'
                          : 'bg-gray-700'
                      )}
                    >
                      <span className={cn(
                        'absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform',
                        notifications[key as keyof typeof notifications] && 'translate-x-5'
                      )} />
                    </button>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Security */}
          {activeSection === 'security' && (
            <Card header={<CardTitle>Security</CardTitle>} padding="md">
              <div className="space-y-4">
                <div className="flex items-center justify-between py-3 border-b border-gray-800">
                  <div>
                    <p className="text-sm font-medium text-gray-200">Password</p>
                    <p className="text-xs text-gray-500">Last changed never</p>
                  </div>
                  <Button variant="secondary" size="sm">Change Password</Button>
                </div>
                <div className="flex items-center justify-between py-3 border-b border-gray-800">
                  <div>
                    <p className="text-sm font-medium text-gray-200">Two-Factor Authentication</p>
                    <p className="text-xs text-gray-500">Add extra security to your account</p>
                  </div>
                  <Button variant="secondary" size="sm">Enable 2FA</Button>
                </div>
                <div className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-gray-200">Active Sessions</p>
                    <p className="text-xs text-gray-500">1 active session</p>
                  </div>
                  <Button variant="danger" size="sm">Sign Out All</Button>
                </div>
              </div>
            </Card>
          )}

          {/* Disclaimer */}
          <div className="bg-yellow-500/5 border border-yellow-500/20 rounded-xl p-4">
            <div className="flex gap-3">
              <AlertTriangle className="h-4 w-4 text-yellow-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-yellow-300 text-xs font-medium mb-1">Educational Platform Disclaimer</p>
                <p className="text-yellow-500/70 text-xs leading-relaxed">
                  Fin is a paper trading simulation for educational purposes only. All capital is virtual.
                  Nothing here constitutes financial advice. Past simulated performance does not predict real results.
                  Always conduct your own research before making real investment decisions.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* New Account Modal */}
      <Modal
        open={showNewAccount}
        onClose={() => { setShowNewAccount(false); setNewAccountName(''); }}
        title="Create Trading Account"
        size="sm"
      >
        <div className="space-y-4">
          <Input
            label="Account Name"
            value={newAccountName}
            onChange={(e) => setNewAccountName(e.target.value)}
            placeholder="e.g. Aggressive Growth, Conservative"
          />
          <div>
            <label className="text-sm font-medium text-gray-300 block mb-1.5">Starting Balance</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
              <input
                type="number"
                value={newAccountBalance}
                onChange={(e) => setNewAccountBalance(e.target.value)}
                min="1000"
                max="10000000"
                step="1000"
                className="w-full bg-gray-800 border border-gray-700 rounded-lg pl-7 pr-3 py-2.5 text-sm text-gray-100 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
          <div>
            <label className="text-sm font-medium text-gray-300 block mb-1.5">Currency</label>
            <div className="flex gap-2">
              {['USD', 'INR'].map((c) => (
                <button
                  key={c}
                  onClick={() => setNewAccountCurrency(c)}
                  className={cn(
                    'flex-1 py-2 text-sm font-medium rounded-lg border transition-colors',
                    newAccountCurrency === c
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-400'
                      : 'border-gray-700 text-gray-400 hover:border-gray-600'
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
          <Button
            fullWidth
            loading={createAccountMutation.isPending}
            disabled={!newAccountName.trim()}
            onClick={() => createAccountMutation.mutate()}
          >
            Create Account
          </Button>
        </div>
      </Modal>
    </div>
  );
}
