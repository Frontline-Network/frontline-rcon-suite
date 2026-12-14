import { useQuery } from "@tanstack/react-query";
import { cmd } from "@/utils/fetchUtils";

export const useTemplates = (key) => {
  const {
    data: templates,
    isFetching,
    isError,
  } = useQuery({
    queryKey: ["crcon", "templates", key], // Query key
    queryFn: async () =>
      cmd.GET_MESSAGE_TEMPLATES({ params: { category: key.toUpperCase() } }),
    initialData: [],
  });

  // React Query owns the cached array. Sort a copy so opening an action form
  // cannot mutate shared template data or crash when an older/malformed API
  // response is returned.
  const items = Array.isArray(templates)
    ? templates.filter(
        (item) =>
          item?.id != null &&
          typeof item.title === "string" &&
          typeof item.content === "string"
      )
    : [];
  return {
    templates: items.sort((a, b) => a.title.localeCompare(b.title)),
    loading: isFetching,
    error: isError,
  };
};
