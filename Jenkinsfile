pipeline {
  agent any

  options {
    timestamps()
    timeout(time: 30, unit: 'MINUTES')
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '10'))
  }

  environment {
    REGISTRY = 'ghcr.io/triconty'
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
              docker push "$REGISTRY/orbit-beacon-$s:$IMAGE_TAG" || exit 1
            done
          '''
        }
      }
    }
  }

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
