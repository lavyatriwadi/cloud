FROM jenkins/jenkins:lts

USER root

RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates \
      curl \
      openssh-client \
      python3 \
      python3-venv \
      python3-pip \
      zip \
      unzip \
      docker-cli \
      docker.io \
    && (apt-get install -y --no-install-recommends awscli || pip3 install --no-cache-dir --break-system-packages awscli || true) \
    && rm -rf /var/lib/apt/lists/*

COPY plugins.txt /usr/share/jenkins/ref/plugins.txt
RUN jenkins-plugin-cli --plugin-file /usr/share/jenkins/ref/plugins.txt

COPY init.groovy.d/ /usr/share/jenkins/ref/init.groovy.d/

ENV JAVA_OPTS="-Djenkins.install.runSetupWizard=false"
