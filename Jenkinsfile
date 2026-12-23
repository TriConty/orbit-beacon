pipeline {
  agent any

  triggers { githubPush() }

  options {
    timestamps()
    timeout(time: 30, unit: 'MINUTES')
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '10'))
  }

  environment {
    REGISTRY = 'ghcr.io/triconty'
    VM_HOST = '65.52.161.136'
    TRIVY_CACHE_DIR = '/var/jenkins_home/trivy-cache'
  }

  stages {
    stage('Prepare') {
      steps {
        script {
          env.IMAGE_TAG = sh(returnStdout: true, script: 'git rev-parse --short=7 HEAD').trim()
        }
      }
    }
    stage('Secret scan') {
      steps {
        sh 'gitleaks git . --redact --verbose --no-banner'
      }
    }
    stage('Install dependencies') {
      steps {
        sh 'npm ci'
        sh 'npm ci --prefix services/api'
        sh 'npm ci --prefix services/worker'
      }
    }
    stage('Lint') {
      steps {
        sh 'npm run lint'
      }
    }
    stage('Test') {
      steps {
        sh 'npm test --prefix services/api'
        sh 'npm test --prefix services/worker'
        sh 'npm test --prefix services/frontend'
      }
    }
    stage('Build images') {
      steps {
        sh '''
          BUILD_TIME=$(date -u +%Y-%m-%dT%H:%M:%SZ)
          GITHUB_USER=$(echo "$GIT_URL" | cut -d/ -f4)
          for s in api worker frontend nginx; do
            dir=services/$s
            [ "$s" = nginx ] && dir=nginx
            docker build --pull --no-cache \
              --build-arg GIT_SHA="$IMAGE_TAG" \
              --build-arg BUILD_TIME="$BUILD_TIME" \
              --build-arg GITHUB_USER="$GITHUB_USER" \
              --label org.opencontainers.image.source="$GIT_URL" \
              -t "$REGISTRY/orbit-beacon-$s:$IMAGE_TAG" "$dir" || exit 1
          done
        '''
      }
    }
    stage('Image size limits') {
      steps {
        sh '''
          API_IMAGE="$REGISTRY/orbit-beacon-api:$IMAGE_TAG" \
          WORKER_IMAGE="$REGISTRY/orbit-beacon-worker:$IMAGE_TAG" \
          FRONTEND_IMAGE="$REGISTRY/orbit-beacon-frontend:$IMAGE_TAG" \
          NGINX_IMAGE="$REGISTRY/orbit-beacon-nginx:$IMAGE_TAG" \
          sh scripts/check-image-sizes.sh
        '''
      }
    }
    stage('Image scan') {
      steps {
        sh '''
          failed=0
          for s in api worker frontend nginx; do
            trivy image --scanners vuln --severity HIGH,CRITICAL --exit-code 1 --no-progress \
              "$REGISTRY/orbit-beacon-$s:$IMAGE_TAG" || failed=1
          done
          exit $failed
        '''
      }
    }
    stage('Push images') {
      steps {
        withCredentials([usernamePassword(credentialsId: 'ghcr', usernameVariable: 'REG_USER', passwordVariable: 'REG_TOKEN')]) {
          sh '''
            echo "$REG_TOKEN" | docker login ghcr.io -u "$REG_USER" --password-stdin
            for s in api worker frontend nginx; do
              n=0
              until docker push "$REGISTRY/orbit-beacon-$s:$IMAGE_TAG"; do
                n=$((n+1))
                if [ $n -ge 3 ]; then echo "push of $s FAILED after 3 attempts"; exit 1; fi
                echo "push of $s failed, retry $n of 2 in 10s"; sleep 10
              done
            done
          '''
        }
      }
    }
    stage('Deploy to VM') {
      options { timeout(time: 10, unit: 'MINUTES') }
      steps {
        withCredentials([sshUserPrivateKey(credentialsId: 'vm-ssh', keyFileVariable: 'SSH_KEY', usernameVariable: 'SSH_USER')]) {
          sh '''
            SSH_OPTS="-i $SSH_KEY -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=yes -o UserKnownHostsFile=deploy/known_hosts"
            scp $SSH_OPTS deploy/compose.infra.yaml deploy/compose.app.yaml deploy/deploy.sh "$SSH_USER@$VM_HOST:/opt/beacon/"
            ssh $SSH_OPTS "$SSH_USER@$VM_HOST" "cd /opt/beacon && chmod +x deploy.sh && ./deploy.sh $IMAGE_TAG"
          '''
        }
      }
    }
    stage('Smoke test') {
      options { timeout(time: 5, unit: 'MINUTES') }
      steps {
        script {
          def drill = sh(returnStatus: true, script: "git log -1 --format=%B | grep -qF '[drill:smoke-fail]'") == 0
          if (drill) { echo 'DRILL: smoke test expects a wrong commit on purpose; a rollback should follow' }
          def smoke = withEnv(["EXPECT_COMMIT=${drill ? 'drill-wrong' : env.IMAGE_TAG}"]) { sh(returnStatus: true, script: '''
            for i in $(seq 1 15); do
              if curl -fsS --max-time 5 "http://$VM_HOST/health" >/dev/null && curl -fsS --max-time 5 "http://$VM_HOST/version" | grep -q "\\"commit\\":\\"$EXPECT_COMMIT\\""; then
                echo "smoke test passed for $IMAGE_TAG"; exit 0
              fi
              sleep 4
            done
            echo "smoke test FAILED for $IMAGE_TAG"; exit 1
          ''') }
          if (smoke != 0) {
            withCredentials([sshUserPrivateKey(credentialsId: 'vm-ssh', keyFileVariable: 'SSH_KEY', usernameVariable: 'SSH_USER')]) {
              sh '''
                SSH_OPTS="-i $SSH_KEY -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=yes -o UserKnownHostsFile=deploy/known_hosts"
                ssh $SSH_OPTS "$SSH_USER@$VM_HOST" 'cd /opt/beacon && PREV=$(cat state/prev-good) && [ "$PREV" != none ] && echo "rolling back to $PREV" && ./deploy.sh "$PREV"' || echo "ROLLBACK COULD NOT RUN"
              '''
            }
            error("Smoke test failed for ${env.IMAGE_TAG}; rolled back to the previous version")
          }
        }
      }
    }  }

  post {
    always {
      sh 'docker logout ghcr.io || true'
      sh '''
        for s in api worker frontend nginx; do
          docker image rm "$REGISTRY/orbit-beacon-$s:$IMAGE_TAG" || true
        done
      '''
      deleteDir()
    }
  }
}
