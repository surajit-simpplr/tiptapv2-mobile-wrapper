export function urlForProfile(peopleId) {
  return `/people/${peopleId}`;
}

export function urlForSiteId(siteId) {
  return `/site/${siteId}`;
}
export function urlForUsergroupId(groupId) {
  return `/group/${groupId}`;
}

export const getUsersAndSites = async ({ query }) => {
  const value = query.trim();

  if (value === "" || value?.length < 0) {
    return [];
  }
  // Clear previous results
  window.mentionResults = [];

  // Ask Android
  if (window.Android?.onMentionQuery) {
    window.Android.onMentionQuery(value);
  }
  if (window.webkit?.messageHandlers?.onMentionQuery) {
    window.webkit.messageHandlers.onMentionQuery.postMessage(value);
  }

  // Now wait for Android response or timeout
  const results = await new Promise((resolve) => {
    const timeout = setTimeout(() => {
      console.warn("Android mention query timeout");
      resolve([]); // return empty if no response
    }, 3000); // <-- 3 seconds

    window.resolveMentionResults = (data) => {
      clearTimeout(timeout);
      const parsedData = typeof data === "string" ? JSON.parse(data) : data;
      resolve(parsedData);
    };
  });

  console.log("results", results);

  // Process the results
  if (results?.length > 0) {
    const records = results?.map((result) => {
      if (result.type === "conversation")
        return {
          ...result,
          name: result.name,
          groupId: result.id,
          access: result.accessType === "PUBLIC" ? "public" : "private",
        };
      if (result?.type === "user-group")
        return {
          ...result,
          name: result.handle,
          groupId: result.id,
          access: "userGroup",
        };
      return {
        ...result,
        peopleId: `${result.id},${result.externalUserId}`,
        img: result.profilePicture,
        // title: `@${result.uniqueChatHandle}`,
      };
    });
    return records;
  }

  return [];
};

export const tiptapUtilities = {
  getUsersAndSites,
  getUserUrl: (userId) => urlForProfile(userId),
  getSiteUrl: (siteId) => urlForSiteId(siteId),
  getUserGroupUrl: (groupId) => urlForUsergroupId(groupId),
};
