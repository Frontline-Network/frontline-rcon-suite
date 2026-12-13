import { useState, useMemo, useRef } from "react";

export const useSelectionMenu = (options, { getOptionLabel } = {}) => {
  const [search, setSearch] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const searchInputRef = useRef(null);

  const sortedOptions = useMemo(() => {
    if (!isOpen) return [];
    return Object.keys(options).sort((a, b) => {
      if (options[a] && options[b]) {
        return a.localeCompare(b);
      }
      if (options[a]) return -1;
      if (options[b]) return 1;
      return a.localeCompare(b);
    });
  }, [isOpen]);

  const hasSelected = useMemo(() => {
    return Object.values(options).some((value) => value);
  }, [options]);

  const filteredOptions = sortedOptions.filter((optionName) => {
    const fold = value => String(value).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    return [optionName, getOptionLabel?.(optionName)].filter(Boolean).some(value => fold(value).includes(fold(search)));
  });

  const onOpen = () => {
    setIsOpen(true);
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);
  };

  const onClose = () => {
    setIsOpen(false);
    setSearch("");
  };

  return {
    search,
    setSearch,
    hasSelected,
    filteredOptions,
    onOpen,
    onClose,
    searchInputRef,
  };
};
