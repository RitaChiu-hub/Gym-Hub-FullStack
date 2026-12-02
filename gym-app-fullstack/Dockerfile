# Start from a small official Node.js image
FROM node:24-alpine

# All the following commands run inside /app in the image
WORKDIR /app

# Install production dependencies first, so Docker can reuse this
# step when only the code changes
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Copy only the backend code
COPY server ./server

ENV NODE_ENV=production
EXPOSE 3000

# Docker checks this every 30 seconds to see if the server is still healthy
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://localhost:3000/api/health || exit 1

# Run as the non-root "node" user that the image provides
USER node

CMD ["node", "server/server.js"]