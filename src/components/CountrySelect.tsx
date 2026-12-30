import { useState, useEffect, useRef, useMemo } from 'react';
import { Search, Globe, ChevronDown, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { COUNTRIES, type CountryData } from '@/lib/countries';
import { Input } from '@/components/ui/Field';
import { dateLocale } from '@/lib/i18n';
import { shownCountry } from '@/lib/countryName';
import Flag from '@/components/ui/Flag';

interface CountrySelectProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  hasError?: boolean;
}

export default function CountrySelect({ 
  value, 
  onChange, 
  placeholder = 'Search country...', 
  className = '', 
  hasError = false 
}: CountrySelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Find currently selected country
  const selectedCountry = useMemo(() => {
    if (!value) return null;
    return COUNTRIES.find(c => c.name === value || c.code === value) || null;
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const tag = String(dateLocale() ?? '');
  const countries = useMemo(() => {
    const all = COUNTRIES.map((c) => ({ ...c, shown: shownCountry(c) }));
    return tag ? all.sort((a, b) => a.shown.localeCompare(b.shown, tag)) : all;
  }, [tag]);
  const filteredCountries = useMemo(() => {
    if (!searchTerm) return countries;
    const lower = searchTerm.toLowerCase();
    return countries.filter(c => 
      c.shown.toLowerCase().includes(lower) ||
      c.name.toLowerCase().includes(lower) || 
      c.code.toLowerCase().includes(lower) ||
      (c.dial_code && c.dial_code.includes(lower))
    );
  }, [searchTerm, countries]);

  const handleSelect = (country: CountryData) => {
    onChange(country.name);
    setIsOpen(false);
    setSearchTerm('');
  };

  return (
    <div className={`relative ${className}`} ref={wrapperRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full bg-bg-secondary border ${hasError ? 'border-red-500' : 'border-glass-border'} rounded-xl py-3 px-4 flex items-center justify-between text-sm outline-none focus:border-accent-primary transition-colors`}
      >
        <div className="flex items-center gap-2 truncate">
          {selectedCountry ? (
            <>
              <Flag code={selectedCountry.code} size={24} />
              <span className="text-text-primary font-medium" translate="no">{shownCountry(selectedCountry)}</span>
              {selectedCountry.dial_code && (
                <span className="text-text-secondary text-xs">({selectedCountry.dial_code})</span>
              )}
            </>
          ) : (
            <>
              <Globe size={18} className="text-text-secondary" />
              <span className="text-text-secondary">{placeholder}</span>
            </>
          )}
        </div>
        <ChevronDown size={16} className={`text-text-secondary transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -5 }}
            className="absolute z-[999] w-full mt-2 bg-bg-primary border border-glass-border rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[300px]"
          >
            <div className="p-2 border-b border-glass-border bg-bg-secondary/50 sticky top-0 z-10">
              <div className="relative">
                <Search size={14} className="absolute start-3 top-1/2 -translate-y-1/2 text-text-secondary" />
                <Input
                  type="text"
                  placeholder="Search countries..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="ps-9 pe-3"
                  autoFocus
                />
              </div>
            </div>
            
            <div className="overflow-y-auto flex-1 p-1">
              {filteredCountries.length > 0 ? (
                filteredCountries.map((country) => (
                  <button
                    key={country.code}
                    type="button"
                    onClick={() => handleSelect(country)}
                    className={`w-full text-start px-3 py-2.5 rounded-lg hover:bg-bg-secondary transition-colors text-sm flex items-center justify-between group ${selectedCountry?.code === country.code ? 'bg-accent-primary/10 text-accent-primary' : 'text-text-primary'}`}
                  >
                    <div className="flex items-center gap-3 truncate">
                      <Flag code={country.code} size={24} />
                      <span className="truncate" translate="no">{country.shown}</span>
                      {country.dial_code && (
                        <span className="text-text-secondary text-xs whitespace-nowrap opacity-60 group-hover:opacity-100">
                          {country.dial_code}
                        </span>
                      )}
                    </div>
                    {selectedCountry?.code === country.code && (
                      <Check size={16} className="text-accent-primary shrink-0" />
                    )}
                  </button>
                ))
              ) : (
                <div className="px-4 py-6 text-center text-text-secondary text-sm">
                  No countries found
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
