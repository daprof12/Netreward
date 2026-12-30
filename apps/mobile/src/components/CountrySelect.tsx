import ToastHost from '@/components/ui/ToastHost';
import React, { useState, useMemo } from 'react';
import { View, Text, TextInput, StyleSheet, Modal, FlatList, Platform, SafeAreaView } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { Globe, ChevronDown, Check, Search, X } from 'lucide-react-native';
import { useThemeColors, shadows } from '@/theme';
import { COUNTRIES, type CountryData } from '@/lib/countries';

interface CountrySelectProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hasError?: boolean;
}

export default function CountrySelect({ value, onChange, placeholder = 'Select your country', hasError = false }: CountrySelectProps) {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const selectedCountry = useMemo(() => {
    if (!value) return null;
    return COUNTRIES.find(c => c.name === value || c.code === value) || null;
  }, [value]);

  const filteredCountries = useMemo(() => {
    if (!searchTerm) return COUNTRIES;
    const lower = searchTerm.toLowerCase();
    return COUNTRIES.filter(c => 
      c.name.toLowerCase().includes(lower) || 
      c.code.toLowerCase().includes(lower) ||
      (c.dial_code && c.dial_code.includes(lower))
    );
  }, [searchTerm]);

  const handleSelect = (country: CountryData) => {
    onChange(country.name);
    setIsOpen(false);
    setSearchTerm('');
  };

  return (
    <>
      <Pressable 
        style={[styles.inputContainer, hasError && styles.inputError]} 
        onPress={() => setIsOpen(true)}
      >
        <View style={styles.valueRow}>
          {selectedCountry ? (
            <>
              <Text style={styles.flagText}>{selectedCountry.flag}</Text>
              <Text style={styles.countryName} numberOfLines={1}>{selectedCountry.name}</Text>
              {selectedCountry.dial_code && (
                <Text style={styles.dialCode}>({selectedCountry.dial_code})</Text>
              )}
            </>
          ) : (
            <>
              <Globe size={20} color={colors.textSecondary} style={styles.leftIcon} />
              <Text style={styles.placeholderText}>{placeholder}</Text>
            </>
          )}
        </View>
        <ChevronDown size={20} color={colors.textSecondary} />
      </Pressable>

      <Modal visible={isOpen} animationType="slide" transparent={true}>
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalContent}>
            
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Country</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setIsOpen(false)} style={styles.closeButton}>
                <X size={24} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.searchContainer}>
              <Search size={20} color={colors.textSecondary} style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search countries..."
                placeholderTextColor={colors.textTertiary}
                value={searchTerm}
                onChangeText={setSearchTerm}
                autoFocus={Platform.OS === 'ios'} // Auto-focus on iOS can be smoother
              />
              {searchTerm.length > 0 && (
                <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setSearchTerm('')} style={styles.clearSearch}>
                  <X size={16} color={colors.textSecondary} />
                </Pressable>
              )}
            </View>

            <FlatList
              data={filteredCountries}
              keyExtractor={(item) => item.code}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const isSelected = selectedCountry?.code === item.code;
                return (
                  <Pressable
                    style={[styles.itemContainer, isSelected && styles.itemSelected]}
                    onPress={() => handleSelect(item)}
                  >
                    <Text style={styles.itemFlag}>{item.flag}</Text>
                    <Text style={[styles.itemName, isSelected && styles.itemTextSelected]}>
                      {item.name}
                    </Text>
                    {item.dial_code && (
                      <Text style={styles.itemDialCode}>{item.dial_code}</Text>
                    )}
                    {isSelected && (
                      <Check size={20} color={colors.accentText} style={styles.checkIcon} />
                    )}
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyText}>No countries found</Text>
                </View>
              }
            />
          </View>
        </SafeAreaView>
        <ToastHost />
      </Modal>
    </>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.bgSecondary,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    height: 50,
    paddingHorizontal: 14,
  },
  inputError: {
    borderColor: colors.error,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  leftIcon: {
    marginRight: 10,
  },
  flagText: {
    fontSize: 24,
    marginRight: 10,
    lineHeight: 28,
  },
  countryName: {
    color: colors.textPrimary,
    fontSize: 15,
    flexShrink: 1,
  },
  dialCode: {
    color: colors.textSecondary,
    fontSize: 13,
    marginLeft: 6,
  },
  placeholderText: {
    color: colors.textTertiary,
    fontSize: 15,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.bgPrimary,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    height: '85%',
    ...shadows.md,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.glassBorder,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  closeButton: {
    padding: 4,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.glass, ...shadows.glass,
    margin: 16,
    borderRadius: 20,
    paddingHorizontal: 12,
    height: 44,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 16,
    height: '100%',
  },
  clearSearch: {
    padding: 4,
  },
  itemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.glassBorder,
  },
  itemSelected: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
  },
  itemFlag: {
    fontSize: 24,
    marginRight: 12,
  },
  itemName: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 16,
  },
  itemTextSelected: {
    color: colors.accentText,
    fontWeight: '600',
  },
  itemDialCode: {
    color: colors.textSecondary,
    fontSize: 14,
    marginLeft: 8,
  },
  checkIcon: {
    marginLeft: 12,
  },
  emptyContainer: {
    padding: 32,
    alignItems: 'center',
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: 16,
  },
});
